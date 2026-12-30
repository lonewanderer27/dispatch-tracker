-- 0109_invoice_separate_qty_and_hours: separate Qty (quantity) and Hours (hours) fields on
-- invoice_lines, template-level column defaults on invoice_templates (default_show_qty,
-- default_show_hours), and per-invoice display/pricing toggles on invoices (show_qty, show_hours).

-- 1. Template defaults: general/client templates default to Qty only; billed-to templates default to Hours only.
alter table public.invoice_templates
  add column default_show_qty   boolean not null default true,
  add column default_show_hours boolean not null default false;

alter table public.invoice_templates
  add constraint invoice_templates_default_columns_check
    check (default_show_qty or default_show_hours);

alter table public.invoice_templates disable trigger user;
update public.invoice_templates
   set default_show_qty   = (company_billed_to_id is null),
       default_show_hours = (company_billed_to_id is not null);
alter table public.invoice_templates enable trigger user;

-- 2. Per-invoice display/pricing toggles on invoices.
alter table public.invoices
  add column show_qty   boolean not null default true,
  add column show_hours boolean not null default false;

alter table public.invoices
  add constraint invoices_show_columns_check
    check (show_qty or show_hours);

-- 3. Separate quantity and hours on invoice_lines (at least one must be set and > 0).
alter table public.invoice_lines
  alter column quantity drop not null,
  drop constraint if exists invoice_lines_quantity_check,
  add column hours numeric(10, 2);

alter table public.invoice_lines
  add constraint invoice_lines_quantity_check
    check (quantity is null or quantity > 0),
  add constraint invoice_lines_hours_check
    check (hours is null or hours > 0),
  add constraint invoice_lines_qty_or_hours_check
    check (quantity is not null or hours is not null);

-- Backfill existing invoices & lines from their template defaults (triggers temporarily off for frozen rows).
alter table public.invoices disable trigger user;
alter table public.invoice_lines disable trigger user;

update public.invoices i
   set show_qty   = t.default_show_qty,
       show_hours = t.default_show_hours
  from public.invoice_templates t
 where t.id = i.invoice_template_id;

update public.invoice_lines l
   set hours    = case when i.show_hours then l.quantity else null end,
       quantity = case when i.show_qty then l.quantity else null end
  from public.invoices i
 where i.id = l.invoice_id;

update public.invoices i
   set total_hours = case
     when i.show_hours then coalesce((select sum(l.hours) from public.invoice_lines l where l.invoice_id = i.id), 0)
     else 0
   end;

alter table public.invoice_lines enable trigger user;
alter table public.invoices enable trigger user;

-- 4. Update price_invoice_lines to support separate quantity and hours with p_show_qty / p_show_hours.
drop function if exists public.price_invoice_lines(jsonb, uuid, numeric);

create function public.price_invoice_lines(
  p_lines      jsonb,
  p_company_id uuid,
  p_tip        numeric default 0,
  p_show_qty   boolean default true,
  p_show_hours boolean default false
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_show_qty    boolean := coalesce(p_show_qty, false);
  v_show_hours  boolean := coalesce(p_show_hours, false);
  v_gst         numeric(5, 2);
  v_subtotal    numeric(12, 2);
  v_gst_amount  numeric(12, 2);
  v_tip         numeric(12, 2);
  v_total_hours numeric(10, 2);
  v_lines       jsonb;
begin
  if not v_show_qty and not v_show_hours then
    raise exception 'Choose at least one of Qty or Hours' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  if p_tip is not null and round(p_tip, 2) < 0 then
    raise exception 'Tip must be 0 or more' using errcode = '22023';
  end if;
  if exists (
    select 1
      from jsonb_to_recordset(p_lines) as l(
        description text,
        service_date text,
        customer_name text,
        service_address text,
        quantity numeric,
        hours numeric,
        unit_price numeric
      )
     where (
         nullif(trim(coalesce(l.description, '')), '') is null
         and nullif(trim(coalesce(l.service_date, '')), '') is null
         and nullif(trim(coalesce(l.customer_name, '')), '') is null
         and nullif(trim(coalesce(l.service_address, '')), '') is null
       )
        or (v_show_qty and (l.quantity is null or round(l.quantity, 2) <= 0))
        or (v_show_hours and (l.hours is null or round(l.hours, 2) <= 0))
        or l.unit_price is null or round(l.unit_price, 2) < 0
  ) then
    raise exception 'Every line needs a description or service detail, valid Qty/Hours above 0 and a price of 0 or more' using errcode = '22023';
  end if;

  select gst_percent into v_gst from public.company_billing_details where company_id = p_company_id;
  if v_gst is null then
    raise exception 'The issuing company has no GST rate set' using errcode = '22023';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'position', l.ord,
      'description', nullif(trim(coalesce(l.description, '')), ''),
      'service_date', nullif(trim(coalesce(l.service_date, '')), '')::date,
      'customer_name', nullif(trim(coalesce(l.customer_name, '')), ''),
      'service_address', nullif(trim(coalesce(l.service_address, '')), ''),
      'quantity', case when v_show_qty then round(l.quantity, 2) else null end,
      'hours', case when v_show_hours then round(l.hours, 2) else null end,
      'unit_price', round(l.unit_price, 2),
      'amount', round(
        (case when v_show_qty then round(l.quantity, 2) else round(l.hours, 2) end)
        * round(l.unit_price, 2),
        2
      )
    ) order by l.ord), '[]'::jsonb),
    coalesce(sum(round(
      (case when v_show_qty then round(l.quantity, 2) else round(l.hours, 2) end)
      * round(l.unit_price, 2),
      2
    )), 0),
    case
      when v_show_hours then coalesce(sum(round(l.hours, 2)), 0)
      else 0
    end
  into v_lines, v_subtotal, v_total_hours
  from rows from (
    jsonb_to_recordset(p_lines) as (
      description text,
      service_date text,
      customer_name text,
      service_address text,
      quantity numeric,
      hours numeric,
      unit_price numeric
    )
  ) with ordinality as l(description, service_date, customer_name, service_address, quantity, hours, unit_price, ord);

  v_gst_amount := round(v_subtotal * v_gst / 100, 2);
  v_tip := round(coalesce(p_tip, 0), 2);

  return jsonb_build_object(
    'gst_percent', v_gst,
    'subtotal', v_subtotal,
    'gst_amount', v_gst_amount,
    'tip', v_tip,
    'total', v_subtotal + v_gst_amount + v_tip,
    'total_hours', v_total_hours,
    'show_qty', v_show_qty,
    'show_hours', v_show_hours,
    'lines', v_lines
  );
end;
$$;

revoke execute on function public.price_invoice_lines(jsonb, uuid, numeric, boolean, boolean) from public, anon;
grant  execute on function public.price_invoice_lines(jsonb, uuid, numeric, boolean, boolean) to authenticated;

-- 5. Update save_invoice to accept optional p_show_qty / p_show_hours (falling back to template defaults).
drop function if exists public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric);

create function public.save_invoice(
  p_invoice_id                uuid,
  p_expected_updated_at       timestamptz,
  p_issued_by_company_id      uuid,
  p_client_id                 uuid,
  p_bill_to_company_id        uuid,
  p_invoice_template_id       uuid,
  p_invoice_date              date,
  p_due_date                  date,
  p_notes                     text,
  p_lines                     jsonb,
  p_terms_and_conditions      text default null,
  p_cleaning_job_ids          uuid[] default null,
  p_replace_draft_invoice_ids uuid[] default null,
  p_tip                       numeric default 0,
  p_show_qty                  boolean default null,
  p_show_hours                boolean default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tpl_show_qty   boolean;
  v_tpl_show_hours boolean;
  v_show_qty       boolean;
  v_show_hours     boolean;
  v_priced         jsonb;
  v_id             uuid := p_invoice_id;
  v_prefix         text;
  v_date           text;
  v_number         text;
  v_replace_ids    uuid[];
  v_replaced       integer;
begin
  if not public.has_permission('invoices', case when p_invoice_id is null then 'create' else 'update' end) then
    raise exception 'You do not have permission to save invoices' using errcode = '42501';
  end if;
  if p_invoice_date is null then
    raise exception 'An invoice needs a date' using errcode = '22023';
  end if;

  select t.default_show_qty, t.default_show_hours
    into v_tpl_show_qty, v_tpl_show_hours
    from public.invoice_templates t
   where t.id = p_invoice_template_id;

  v_show_qty   := coalesce(p_show_qty, v_tpl_show_qty, true);
  v_show_hours := coalesce(p_show_hours, v_tpl_show_hours, false);

  v_priced := public.price_invoice_lines(p_lines, p_issued_by_company_id, p_tip, v_show_qty, v_show_hours);

  if p_invoice_id is null then
    v_prefix := public.invoice_number_prefix(p_issued_by_company_id);
    v_date := to_char(p_invoice_date, 'YYYYMMDD');
    perform pg_advisory_xact_lock(hashtext(v_prefix || '-' || v_date));
    select v_prefix || '-' || v_date || '-' || lpad((count(*) + 1)::text, 2, '0')
      into v_number
      from public.invoices
     where invoice_number like v_prefix || '-' || v_date || '-%';

    insert into public.invoices (
      issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
      invoice_date, due_date, notes, terms_and_conditions, gst_percent, subtotal, gst_amount, tip,
      total, total_hours, show_qty, show_hours
    ) values (
      p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, v_number,
      p_invoice_date, p_due_date, nullif(trim(p_notes), ''),
      nullif(trim(p_terms_and_conditions), ''),
      (v_priced ->> 'gst_percent')::numeric, (v_priced ->> 'subtotal')::numeric,
      (v_priced ->> 'gst_amount')::numeric, (v_priced ->> 'tip')::numeric,
      (v_priced ->> 'total')::numeric, (v_priced ->> 'total_hours')::numeric,
      v_show_qty, v_show_hours
    )
    returning id into v_id;

    if coalesce(cardinality(p_cleaning_job_ids), 0) > 0 then
      insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
      select v_id, jid
        from unnest(p_cleaning_job_ids) as jid
      on conflict (invoice_id, cleaning_job_id) do nothing;
    end if;

    if coalesce(cardinality(p_replace_draft_invoice_ids), 0) > 0 then
      if not public.has_permission('invoices', 'update') then
        raise exception 'You do not have permission to discard draft invoices' using errcode = '42501';
      end if;
      select array_agg(distinct x) into v_replace_ids
        from unnest(p_replace_draft_invoice_ids) as x;
      update public.invoices
         set invoice_status_id = '20000000-0000-0000-0000-000000000004',
             void_reason = 'Superseded by invoice ' || v_number
       where id = any (v_replace_ids)
         and invoice_status_id = '20000000-0000-0000-0000-000000000001';
      get diagnostics v_replaced = row_count;
      if v_replaced <> coalesce(cardinality(v_replace_ids), 0) then
        raise exception 'One of the existing draft invoices changed status or no longer exists. Reload and try again.'
          using errcode = '40001';
      end if;
    end if;
  else
    update public.invoices
       set issued_by_company_id = p_issued_by_company_id,
           client_id = p_client_id,
           bill_to_company_id = p_bill_to_company_id,
           invoice_template_id = p_invoice_template_id,
           invoice_date = p_invoice_date,
           due_date = p_due_date,
           notes = nullif(trim(p_notes), ''),
           terms_and_conditions = nullif(trim(p_terms_and_conditions), ''),
           gst_percent = (v_priced ->> 'gst_percent')::numeric,
           subtotal = (v_priced ->> 'subtotal')::numeric,
           gst_amount = (v_priced ->> 'gst_amount')::numeric,
           tip = (v_priced ->> 'tip')::numeric,
           total = (v_priced ->> 'total')::numeric,
           total_hours = (v_priced ->> 'total_hours')::numeric,
           show_qty = v_show_qty,
           show_hours = v_show_hours
     where id = p_invoice_id
       and invoice_status_id = '20000000-0000-0000-0000-000000000001'
       and updated_at = p_expected_updated_at;
    if not found then
      raise exception 'That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.'
        using errcode = '40001';
    end if;
    delete from public.invoice_lines where invoice_id = v_id;

    if p_cleaning_job_ids is not null then
      delete from public.invoice_cleaning_jobs where invoice_id = v_id;
      if cardinality(p_cleaning_job_ids) > 0 then
        insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
        select v_id, jid
          from unnest(p_cleaning_job_ids) as jid
        on conflict (invoice_id, cleaning_job_id) do nothing;
      end if;
    end if;
  end if;

  insert into public.invoice_lines (
    invoice_id, position, description, service_date, customer_name, service_address, quantity,
    hours, unit_price
  )
  select
    v_id,
    (l ->> 'position')::integer,
    l ->> 'description',
    nullif(l ->> 'service_date', '')::date,
    l ->> 'customer_name',
    l ->> 'service_address',
    (l ->> 'quantity')::numeric,
    (l ->> 'hours')::numeric,
    (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric, boolean, boolean) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric, boolean, boolean) to authenticated;
