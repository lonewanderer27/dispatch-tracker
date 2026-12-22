-- 0089_invoice_line_details_and_tip: per-line service_date, customer_name, service_address, plus
-- non-taxable invoice tip, total_hours (sum of line quantities/hours), and dropping unused invoices.data.

-- 1. Optional tip and total_hours on invoices, and drop the unused legacy data jsonb column.
alter table public.invoices
  add column tip         numeric(12, 2) not null default 0 check (tip >= 0),
  add column total_hours numeric(10, 2) not null default 0 check (total_hours >= 0),
  drop column if exists data;

-- Backfill total_hours on existing invoices (trigger temporarily off to keep edit-freeze intact).
alter table public.invoices disable trigger user;
update public.invoices i
   set total_hours = coalesce(
     (select sum(l.quantity) from public.invoice_lines l where l.invoice_id = i.id),
     0
   );
alter table public.invoices enable trigger user;

-- 2. Optional per-line Date / Customer / Service Address and nullable description.
alter table public.invoice_lines
  alter column description drop not null,
  drop constraint if exists invoice_lines_description_check,
  add column service_date    date,
  add column customer_name   text,
  add column service_address text;

alter table public.invoice_lines
  add constraint invoice_lines_description_not_blank
    check (description is null or char_length(trim(description)) > 0),
  add constraint invoice_lines_customer_name_not_blank
    check (customer_name is null or char_length(trim(customer_name)) > 0),
  add constraint invoice_lines_service_address_not_blank
    check (service_address is null or char_length(trim(service_address)) > 0),
  add constraint invoice_lines_has_identity
    check (
      description is not null
      or service_date is not null
      or customer_name is not null
      or service_address is not null
    );

-- 3. price_invoice_lines gains p_tip (added after GST) and returns tip, total_hours, and line details.
drop function if exists public.price_invoice_lines(jsonb, uuid);

create function public.price_invoice_lines(
  p_lines      jsonb,
  p_company_id uuid,
  p_tip        numeric default 0
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_gst         numeric(5, 2);
  v_subtotal    numeric(12, 2);
  v_gst_amount  numeric(12, 2);
  v_tip         numeric(12, 2);
  v_total_hours numeric(10, 2);
  v_lines       jsonb;
begin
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
        unit_price numeric
      )
     where (
         nullif(trim(coalesce(l.description, '')), '') is null
         and nullif(trim(coalesce(l.service_date, '')), '') is null
         and nullif(trim(coalesce(l.customer_name, '')), '') is null
         and nullif(trim(coalesce(l.service_address, '')), '') is null
       )
        or l.quantity is null or round(l.quantity, 2) <= 0
        or l.unit_price is null or round(l.unit_price, 2) < 0
  ) then
    raise exception 'Every line needs a description or service detail, hours/quantity above 0 and a price of 0 or more' using errcode = '22023';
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
      'quantity', round(l.quantity, 2),
      'unit_price', round(l.unit_price, 2),
      'amount', round(round(l.quantity, 2) * round(l.unit_price, 2), 2)
    ) order by l.ord), '[]'::jsonb),
    coalesce(sum(round(round(l.quantity, 2) * round(l.unit_price, 2), 2)), 0),
    coalesce(sum(round(l.quantity, 2)), 0)
  into v_lines, v_subtotal, v_total_hours
  from rows from (
    jsonb_to_recordset(p_lines) as (
      description text,
      service_date text,
      customer_name text,
      service_address text,
      quantity numeric,
      unit_price numeric
    )
  ) with ordinality as l(description, service_date, customer_name, service_address, quantity, unit_price, ord);

  v_gst_amount := round(v_subtotal * v_gst / 100, 2);
  v_tip := round(coalesce(p_tip, 0), 2);

  return jsonb_build_object(
    'gst_percent', v_gst,
    'subtotal', v_subtotal,
    'gst_amount', v_gst_amount,
    'tip', v_tip,
    'total', v_subtotal + v_gst_amount + v_tip,
    'total_hours', v_total_hours,
    'lines', v_lines
  );
end;
$$;

revoke execute on function public.price_invoice_lines(jsonb, uuid, numeric) from public, anon;
grant  execute on function public.price_invoice_lines(jsonb, uuid, numeric) to authenticated;

-- 4. save_invoice gains p_tip numeric default 0 and stores tip, total_hours, and line details.
drop function if exists public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[]);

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
  p_tip                       numeric default 0
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_priced      jsonb;
  v_id          uuid := p_invoice_id;
  v_prefix      text;
  v_date        text;
  v_number      text;
  v_replace_ids uuid[];
  v_replaced    integer;
begin
  if not public.has_permission('invoices', case when p_invoice_id is null then 'create' else 'update' end) then
    raise exception 'You do not have permission to save invoices' using errcode = '42501';
  end if;
  if p_invoice_date is null then
    raise exception 'An invoice needs a date' using errcode = '22023';
  end if;

  v_priced := public.price_invoice_lines(p_lines, p_issued_by_company_id, p_tip);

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
      total, total_hours
    ) values (
      p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, v_number,
      p_invoice_date, p_due_date, nullif(trim(p_notes), ''),
      nullif(trim(p_terms_and_conditions), ''),
      (v_priced ->> 'gst_percent')::numeric, (v_priced ->> 'subtotal')::numeric,
      (v_priced ->> 'gst_amount')::numeric, (v_priced ->> 'tip')::numeric,
      (v_priced ->> 'total')::numeric, (v_priced ->> 'total_hours')::numeric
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
           total_hours = (v_priced ->> 'total_hours')::numeric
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
    unit_price
  )
  select
    v_id,
    (l ->> 'position')::integer,
    l ->> 'description',
    nullif(l ->> 'service_date', '')::date,
    l ->> 'customer_name',
    l ->> 'service_address',
    (l ->> 'quantity')::numeric,
    (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[], numeric) to authenticated;
