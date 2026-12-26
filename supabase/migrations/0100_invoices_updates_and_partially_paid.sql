-- 0100_invoices_updates_and_partially_paid:
-- 1) Add 'Partially Paid' ('20000000-0000-0000-0000-000000000005') to public.invoice_statuses.
-- 2) Create public.invoices_updates (old_status_id, new_status_id, changed_by, created_at) with
--    triggers on public.invoices.
-- 3) Update invoice/payment triggers & RPCs so partial payments move Sent -> Partially Paid,
--    removing all partial payments returns Partially Paid -> Sent, and settling moves -> Paid.

-- 1. Partially Paid invoice status.
insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do update
set name = excluded.name;


-- 2. invoices_updates table (append-only status history via triggers).
create table public.invoices_updates (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.invoices (id) on delete cascade,
  old_status_id uuid null references public.invoice_statuses (id),
  new_status_id uuid not null references public.invoice_statuses (id),
  changed_by    uuid null references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint invoices_updates_status_changed
    check (old_status_id is distinct from new_status_id)
);

create index invoices_updates_invoice_created_at_idx
  on public.invoices_updates (invoice_id, created_at asc, id asc);

create index invoices_updates_changed_by_idx
  on public.invoices_updates (changed_by);

alter table public.invoices_updates enable row level security;

revoke all on public.invoices_updates from anon, authenticated;
grant select on public.invoices_updates to authenticated;

create policy invoices_updates_select
  on public.invoices_updates for select to authenticated
  using ((select public.has_permission('invoices_updates', 'read')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoices_updates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000002', 'invoices_updates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoices_updates', true, false, false, false);


-- 3. Trigger function capturing initial Draft and subsequent invoice status changes.
create function public.record_invoice_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  select p.id
    into v_actor
    from public.profiles p
   where p.id = (select auth.uid());

  if tg_op = 'INSERT' then
    insert into public.invoices_updates (
      invoice_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, null, new.invoice_status_id, v_actor, now()
    );
    return new;
  end if;

  if tg_op = 'UPDATE' and new.invoice_status_id is distinct from old.invoice_status_id then
    insert into public.invoices_updates (
      invoice_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, old.invoice_status_id, new.invoice_status_id, v_actor, now()
    );
  end if;

  return new;
end;
$$;


-- 4. Update invoice & payment triggers to support Partially Paid.
create or replace function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in (
    '20000000-0000-0000-0000-000000000002',  -- Sent
    '20000000-0000-0000-0000-000000000005',  -- Partially Paid
    '20000000-0000-0000-0000-000000000003',  -- Paid
    '20000000-0000-0000-0000-000000000004'   -- Void
  )
     and (to_jsonb(new) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at'])
         is distinct from
         (to_jsonb(old) - array['invoice_status_id', 'paid_on', 'paid_amount', 'void_reason', 'updated_at']) then
    raise exception 'invoice % is sent, paid or void: only its status and payment details can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create or replace function public.invoices_check_status_move()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.invoice_status_id is not null and new.invoice_status_id <> '20000000-0000-0000-0000-000000000001' then
      raise exception 'a new invoice must be a draft'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.invoice_status_id is distinct from old.invoice_status_id
     and (old.invoice_status_id, new.invoice_status_id) not in (
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Draft -> Sent
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Draft -> Void
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000005'::uuid),  -- Sent -> Partially Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent -> Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent -> Void
       ('20000000-0000-0000-0000-000000000005'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Partially Paid -> Paid
       ('20000000-0000-0000-0000-000000000005'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Partially Paid -> Sent
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000005'::uuid),  -- Paid -> Partially Paid
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000002'::uuid)   -- Paid -> Sent
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.payments_check_invoice_and_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_status     uuid;
  v_total      numeric(12, 2);
  v_paid       numeric(12, 2);
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'a payment cannot move to another invoice'
      using errcode = 'restrict_violation';
  end if;

  select invoice_status_id, total
    into v_status, v_total
    from public.invoices
   where id = v_invoice_id
   for update;

  if v_status is null
     or v_status not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'invoice % must be Sent or Partially Paid to change its payments', v_invoice_id
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  select coalesce(sum(amount), 0)
    into v_paid
    from public.payments
   where invoice_id = v_invoice_id
     and (tg_op = 'INSERT' or id <> old.id);

  if v_paid + new.amount > v_total then
    raise exception 'payments total % exceeds invoice total %', v_paid + new.amount, v_total
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create or replace function public.payments_sync_invoice_paid_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id     uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_new_paid       numeric(12, 2);
  v_latest_paid_on date;
  v_total          numeric(12, 2);
  v_status         uuid;
  v_unmarking      boolean := coalesce(current_setting('app.invoice_unmarking_paid', true), '') = v_invoice_id::text;
begin
  select coalesce(sum(p.amount), 0), max(p.paid_on)
    into v_new_paid, v_latest_paid_on
    from public.payments p
   where p.invoice_id = v_invoice_id;

  select total, invoice_status_id
    into v_total, v_status
    from public.invoices
   where id = v_invoice_id;

  if v_status in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005')
     and not v_unmarking then
    if v_total > 0 and v_new_paid >= v_total then
      update public.invoices
         set paid_amount = v_new_paid,
             invoice_status_id = '20000000-0000-0000-0000-000000000003',
             paid_on = v_latest_paid_on
       where id = v_invoice_id;
    elsif v_new_paid > 0 then
      update public.invoices
         set paid_amount = v_new_paid,
             invoice_status_id = '20000000-0000-0000-0000-000000000005',
             paid_on = null
       where id = v_invoice_id;
    elsif v_status = '20000000-0000-0000-0000-000000000005' then
      update public.invoices
         set paid_amount = 0,
             invoice_status_id = '20000000-0000-0000-0000-000000000002',
             paid_on = null
       where id = v_invoice_id;
    else
      update public.invoices
         set paid_amount = v_new_paid
       where id = v_invoice_id;
    end if;
  else
    update public.invoices
       set paid_amount = v_new_paid
     where id = v_invoice_id;
  end if;

  return null;
end;
$$;


-- 5. Backfill pre-existing Sent invoices that already have partial payments, install the
-- invoices_updates triggers, and backfill initial history rows for existing invoices.
update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000005'
 where invoice_status_id = '20000000-0000-0000-0000-000000000002'
   and paid_amount > 0
   and paid_amount < total;

create trigger invoices_record_initial_status
  after insert on public.invoices
  for each row execute function public.record_invoice_status_change();

create trigger invoices_record_status_change
  after update of invoice_status_id on public.invoices
  for each row
  when (old.invoice_status_id is distinct from new.invoice_status_id)
  execute function public.record_invoice_status_change();

insert into public.invoices_updates (
  invoice_id, old_status_id, new_status_id, changed_by, created_at
)
select i.id,
       null,
       i.invoice_status_id,
       null,
       coalesce(
         i.paid_on::timestamp at time zone 'America/Edmonton',
         i.updated_at,
         i.invoice_date::timestamp at time zone 'America/Edmonton'
       )
  from public.invoices i
 where not exists (
   select 1 from public.invoices_updates u
    where u.invoice_id = i.id
 );


-- 6. Update payment & list RPCs to accept and display Partially Paid.
create or replace function public.record_invoice_payment(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_amount             numeric,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null,
  p_note               text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_total      numeric(12, 2);
  v_paid       numeric(12, 2);
  v_remaining  numeric(12, 2);
  v_amount     numeric(12, 2);
  v_method     text := nullif(trim(p_payment_method), '');
  v_reference  text := nullif(trim(p_payment_reference), '');
  v_note       text := nullif(trim(p_note), '');
  v_payment_id uuid;
begin
  if not public.has_permission('payments', 'create')
     or not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to record invoice payments' using errcode = '42501';
  end if;

  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'Only a sent or partially paid invoice can receive payments' using errcode = '22023';
  end if;

  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;

  if p_amount is null or round(p_amount, 2) <= 0 then
    raise exception 'Payment amount must be greater than 0' using errcode = '22023';
  end if;

  select total, paid_amount
    into v_total, v_paid
    from public.invoices
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id
   for update;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  v_remaining := v_total - v_paid;
  if v_remaining <= 0 then
    raise exception 'This invoice is already fully paid' using errcode = '22023';
  end if;

  v_amount := round(p_amount, 2);

  if v_amount > v_remaining then
    raise exception 'Payment amount (%) exceeds the remaining balance (%)', v_amount, v_remaining
      using errcode = '22023';
  end if;

  -- Inserting into payments triggers payments_sync_invoice_paid_amount, transitioning Sent ->
  -- Partially Paid when partial or -> Paid when cumulative payments reach total.
  insert into public.payments (
    invoice_id, amount, paid_on, payment_method, payment_reference, note
  ) values (
    p_invoice_id, v_amount, p_paid_on, v_method, v_reference, v_note
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

create or replace function public.mark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null,
  p_note               text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_total     numeric(12, 2);
  v_paid      numeric(12, 2);
  v_remaining numeric(12, 2);
  v_method    text := nullif(trim(p_payment_method), '');
  v_reference text := nullif(trim(p_payment_reference), '');
  v_note      text := nullif(trim(p_note), '');
begin
  if not public.has_permission('invoices', 'update')
     or not public.has_permission('payments', 'create') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005') then
    raise exception 'Only a sent or partially paid invoice can be marked paid' using errcode = '22023';
  end if;
  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;

  select total, paid_amount
    into v_total, v_paid
    from public.invoices
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id
   for update;

  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  v_remaining := v_total - v_paid;

  if v_remaining > 0 then
    insert into public.payments (
      invoice_id, amount, paid_on, payment_method, payment_reference, note
    ) values (
      p_invoice_id, v_remaining, p_paid_on, v_method, v_reference, v_note
    );
  else
    update public.invoices
       set invoice_status_id = '20000000-0000-0000-0000-000000000003',
           paid_on = p_paid_on
     where id = p_invoice_id;
  end if;
end;
$$;

create or replace function public.unmark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update')
     or not public.has_permission('payments', 'delete') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000003' then
    raise exception 'Only a paid invoice can be unmarked' using errcode = '22023';
  end if;

  perform set_config('app.invoice_unmarking_paid', p_invoice_id::text, true);

  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002',
         paid_on = null
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;

  if not found then
    perform set_config('app.invoice_unmarking_paid', '', true);
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  delete from public.payments where invoice_id = p_invoice_id;
  perform set_config('app.invoice_unmarking_paid', '', true);
end;
$$;

create or replace function public.delete_invoice_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_invoice_id     uuid;
  v_status_id      uuid;
  v_remaining_paid numeric(12, 2);
begin
  if not public.has_permission('payments', 'delete')
     or not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to remove invoice payments' using errcode = '42501';
  end if;

  select p.invoice_id, i.invoice_status_id
    into v_invoice_id, v_status_id
    from public.payments p
    join public.invoices i on i.id = p.invoice_id
   where p.id = p_payment_id
   for update of p, i;

  if not found then
    raise exception 'That payment no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_status_id not in (
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000003'
  ) then
    raise exception 'Payments on this invoice status cannot be removed' using errcode = '22023';
  end if;

  if v_status_id = '20000000-0000-0000-0000-000000000003' then
    select coalesce(sum(amount), 0)
      into v_remaining_paid
      from public.payments
     where invoice_id = v_invoice_id
       and id <> p_payment_id;

    update public.invoices
       set invoice_status_id = case
             when v_remaining_paid > 0 then '20000000-0000-0000-0000-000000000005'::uuid
             else '20000000-0000-0000-0000-000000000002'::uuid
           end,
           paid_on = null
     where id = v_invoice_id;
  end if;

  delete from public.payments where id = p_payment_id;
end;
$$;

-- Include Partially Paid in lifecycle status sorting on get_invoices.
create or replace function public.get_invoices(
  p_search       text      default null,
  p_status_ids   uuid[]    default null,
  p_include_void boolean   default false,
  p_sort_by      text      default 'date',
  p_sort_dir     text      default 'desc',
  p_page         integer   default 1,
  p_page_size    integer   default 10,
  p_issuer_ids   uuid[]    default null,
  p_bill_to_ids  uuid[]    default null
)
returns table (
  id               uuid,
  invoice_number   text,
  invoice_date     date,
  due_date         date,
  bill_to_name     text,
  bill_to_kind     text,
  issued_by_name   text,
  total            numeric,
  status_id        uuid,
  status_name      text,
  paid_on          date,
  updated_at       timestamptz,
  issued_by_color  text,
  bill_to_color    text,
  linked_jobs      jsonb,
  paid_amount      numeric,
  total_count      bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_words  text[] := array(
    select lower(w) from regexp_split_to_table(trim(coalesce(p_search, '')), '\s+') as w where w <> ''
  );
  v_order  uuid[] := array[
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000004']::uuid[];
begin
  if p_sort_by is null or p_sort_by not in ('date', 'number', 'client', 'issuer', 'total', 'status') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select i.id, i.invoice_number, i.invoice_date, i.due_date,
           coalesce(c.name, bc.name) as bill_to_name,
           case when i.client_id is not null then 'client' else 'company' end as bill_to_kind,
           ic.name as issued_by_name,
           i.total, i.paid_amount, i.invoice_status_id as status_id, s.name as status_name, i.paid_on, i.updated_at,
           ic.color_motif as issued_by_color,
           bc.color_motif as bill_to_color
    from public.invoices i
    join public.invoice_statuses s on s.id = i.invoice_status_id
    join public.companies ic on ic.id = i.issued_by_company_id
    left join public.clients c on c.id = i.client_id
    left join public.companies bc on bc.id = i.bill_to_company_id
    where (coalesce(cardinality(p_status_ids), 0) = 0 or i.invoice_status_id = any (p_status_ids))
      and (coalesce(cardinality(p_issuer_ids), 0) = 0 or i.issued_by_company_id = any (p_issuer_ids))
      and (
        coalesce(cardinality(p_bill_to_ids), 0) = 0
        or i.client_id = any (p_bill_to_ids)
        or i.bill_to_company_id = any (p_bill_to_ids)
      )
      and (coalesce(p_include_void, false)
           or i.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
           or i.invoice_status_id = any (coalesce(p_status_ids, array[]::uuid[])))
      and not exists (
        select 1
        from unnest(v_words) as w
        where strpos(lower(i.invoice_number), w) = 0
          and strpos(lower(coalesce(c.name, bc.name)), w) = 0
          and not exists (
            select 1
              from public.invoice_cleaning_jobs sicj
              join public.cleaning_jobs sj on sj.id = sicj.cleaning_job_id
              join public.clients sjc on sjc.id = sj.client_id
             where sicj.invoice_id = i.id
               and strpos(lower(sjc.name), w) > 0
          )
      )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'date' and p_sort_dir = 'asc'     then f.invoice_date end asc  nulls last,
          case when p_sort_by = 'date' and p_sort_dir = 'desc'    then f.invoice_date end desc nulls last,
          case when p_sort_by = 'number' and p_sort_dir = 'asc'   then lower(f.invoice_number) end asc  nulls last,
          case when p_sort_by = 'number' and p_sort_dir = 'desc'  then lower(f.invoice_number) end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'   then lower(f.bill_to_name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc'  then lower(f.bill_to_name) end desc nulls last,
          case when p_sort_by = 'issuer' and p_sort_dir = 'asc'   then lower(f.issued_by_name) end asc  nulls last,
          case when p_sort_by = 'issuer' and p_sort_dir = 'desc'  then lower(f.issued_by_name) end desc nulls last,
          case when p_sort_by = 'total' and p_sort_dir = 'asc'    then f.total end asc  nulls last,
          case when p_sort_by = 'total' and p_sort_dir = 'desc'   then f.total end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'   then array_position(v_order, f.status_id) end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc'  then array_position(v_order, f.status_id) end desc nulls last,
          f.invoice_date desc,
          f.invoice_number desc,
          f.id
      ) as pos
    from filtered f
  )
  select f.id, f.invoice_number, f.invoice_date, f.due_date, f.bill_to_name, f.bill_to_kind, f.issued_by_name,
         f.total, f.status_id, f.status_name, f.paid_on, f.updated_at,
         f.issued_by_color, f.bill_to_color,
         (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'schedule', j.schedule, 'client_name', jc.name)
                                   order by j.schedule, j.id), '[]'::jsonb)
            from public.invoice_cleaning_jobs icj
            join public.cleaning_jobs j on j.id = icj.cleaning_job_id
            join public.clients jc on jc.id = j.client_id
           where icj.invoice_id = f.id),
         f.paid_amount,
         r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

-- Recognize Partially Paid (2000...0005) in get_cleaning_jobs payment status lookups and sorting.
create or replace function public.get_cleaning_jobs(
  p_cleaner_ids         uuid[]    default null,
  p_company_ids         uuid[]    default null,
  p_client_ids          uuid[]    default null,
  p_cleaning_type_ids   uuid[]    default null,
  p_cleaning_status_ids uuid[]    default null,
  p_feedback_search     text      default null,
  p_ratings             integer[] default null,
  p_date_range          text      default null,
  p_date_from           date      default null,
  p_date_to             date      default null,
  p_time_zone           text      default 'America/Edmonton',
  p_sort_by             text      default 'schedule',
  p_sort_dir            text      default 'desc',
  p_page                integer   default 1,
  p_page_size           integer   default 10,
  p_search              text      default null,
  p_uninvoiced_only     boolean   default false,
  p_recurring_type_ids  uuid[]    default null,
  p_payment_statuses    text[]    default null
)
returns table (
  id                     uuid,
  schedule               timestamptz,
  rate                   numeric,
  pets                   text,
  description            text,
  status_name            text,
  client_id              uuid,
  client_name            text,
  company_id             uuid,
  company_name           text,
  company_color          text,
  status_color           text,
  address                text,
  contact_no             text,
  whatsapp               text,
  messenger_link         text,
  cleaners               jsonb,
  cleaning_types         jsonb,
  feedbacks              jsonb,
  avg_rating             numeric,
  status_id              uuid,
  recurring_type_id      uuid,
  recurring_type_name    text,
  recurring_type_color   text,
  payment_status         text,
  payment_percent        integer,
  payment_invoice_id     uuid,
  payment_invoice_number text,
  payment_invoice_total  numeric,
  payment_paid_amount    numeric,
  total_count            bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_search text := nullif(trim(p_feedback_search), '');
  v_any    text := nullif(trim(p_search), '');
  v_tz     text := coalesce(p_time_zone, 'America/Edmonton');
  v_today  timestamp;
  v_from   timestamptz;
  v_to     timestamptz;
begin
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'recurring_type', 'payment_status', 'rating', 'rate') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;
  if p_payment_statuses is not null and exists (
    select 1
      from unnest(p_payment_statuses) as ps
     where ps is null or ps not in ('no_invoice', 'draft', 'awaiting_payment', 'partial', 'paid')
  ) then
    raise exception 'invalid payment status filter' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_today := date_trunc('day', now() at time zone v_tz);
  if p_date_range is not null then
    case p_date_range
      when 'next_month' then
        v_from := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '2 months') at time zone v_tz;
      when 'current_week' then
        v_from := date_trunc('week', v_today) at time zone v_tz;
        v_to   := (date_trunc('week', v_today) + interval '7 days') at time zone v_tz;
      when 'current_month' then
        v_from := date_trunc('month', v_today) at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
      when 'last_3_months' then
        v_from := (v_today - interval '3 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'last_6_months' then
        v_from := (v_today - interval '6 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'custom' then
        if p_date_from is not null and p_date_to is not null and p_date_from > p_date_to then
          raise exception 'date range starts after it ends' using errcode = '22023';
        end if;
        v_from := p_date_from::timestamp at time zone v_tz;
        v_to   := (p_date_to + 1)::timestamp at time zone v_tz;
      else
        raise exception 'invalid date range: %', p_date_range using errcode = '22023';
    end case;
  end if;

  return query
  with ranked as (
    select
      j.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'schedule' and p_sort_dir = 'asc'  then j.schedule end asc  nulls last,
          case when p_sort_by = 'schedule' and p_sort_dir = 'desc' then j.schedule end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'  then lower(c.name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc' then lower(c.name) end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'  then s.sort_order end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc' then s.sort_order end desc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'asc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'desc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end desc nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'asc'  then rt.sort_order end asc  nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'desc' then rt.sort_order end desc nulls last,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'asc'  then sort_ps.rank end asc  nulls first,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'desc' then sort_ps.rank end desc nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'asc'  then j.rate end asc  nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'desc' then j.rate end desc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'asc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'desc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end desc nulls last,
          j.schedule desc,
          j.id
      ) as pos
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
    left join public.recurring_types rt on rt.id = rj.recurring_type_id
    left join lateral (
      select
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 'paid'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or inv.paid_amount > 0 then 'partial'
          else 'awaiting_payment'
        end as status,
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 100
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 400
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or (inv.paid_amount > 0 and inv.total > 0)
            then 200 + greatest(1, least(99, round(inv.paid_amount / inv.total * 100)::integer))
          else 200
        end as rank
      from public.invoice_cleaning_jobs icj
      join public.invoices inv on inv.id = icj.invoice_id
      where (p_sort_by = 'payment_status' or coalesce(cardinality(p_payment_statuses), 0) > 0)
        and icj.cleaning_job_id = j.id
        and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
      order by
        case inv.invoice_status_id
          when '20000000-0000-0000-0000-000000000003' then 1
          when '20000000-0000-0000-0000-000000000005' then 2
          when '20000000-0000-0000-0000-000000000002' then 3
          else 4
        end,
        inv.invoice_date desc,
        inv.updated_at desc
      limit 1
    ) sort_ps on true
    where (v_from is null or j.schedule >= v_from)
      and (v_to is null or j.schedule < v_to)
      and (coalesce(cardinality(p_client_ids), 0) = 0 or j.client_id = any (p_client_ids))
      and (coalesce(cardinality(p_company_ids), 0) = 0 or c.company_id = any (p_company_ids))
      and (coalesce(cardinality(p_cleaner_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_assignments a
            where a.cleaning_job_id = j.id and a.cleaner_id = any (p_cleaner_ids)))
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and (coalesce(cardinality(p_cleaning_type_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_cleaning_types jct
            where jct.cleaning_job_id = j.id and jct.cleaning_type_id = any (p_cleaning_type_ids)))
      and (coalesce(cardinality(p_recurring_type_ids), 0) = 0
           or rj.recurring_type_id = any (p_recurring_type_ids))
      and (coalesce(cardinality(p_payment_statuses), 0) = 0
           or coalesce(sort_ps.status, 'no_invoice') = any (p_payment_statuses))
      and (not coalesce(p_uninvoiced_only, false) or not exists (
            select 1
              from public.invoice_cleaning_jobs icj
              join public.invoices inv on inv.id = icj.invoice_id
             where icj.cleaning_job_id = j.id
               and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'))
      and (v_any is null or strpos(lower(coalesce(j.pets, '')), lower(v_any)) > 0
           or strpos(lower(coalesce(j.description, '')), lower(v_any)) > 0
           or exists (
             select 1 from public.properties pr
              where pr.id = j.property_id
                and (strpos(lower(pr.address_line_1), lower(v_any)) > 0
                  or strpos(lower(coalesce(pr.address_line_2, '')), lower(v_any)) > 0
                  or strpos(lower(pr.city), lower(v_any)) > 0
                  or strpos(lower(pr.province_state), lower(v_any)) > 0
                  or strpos(lower(pr.postal_code), lower(v_any)) > 0))
           or exists (
             select 1 from public.cleaning_feedbacks f
              where f.cleaning_job_id = j.id
                and strpos(lower(coalesce(f.feedback, '')), lower(v_any)) > 0))
      and (v_search is null or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id
              and strpos(lower(f.feedback), lower(v_search)) > 0))
      and (coalesce(cardinality(p_ratings), 0) = 0 or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id and f.rating = any (p_ratings)))
  )
  select
    j.id,
    j.schedule,
    j.rate,
    j.pets,
    j.description,
    s.name,
    c.id,
    c.name,
    co.id,
    co.name,
    co.color_motif,
    s.color_motif,
    public.get_complete_address_for_property_id(j.property_id),
    nullif(btrim(k.contact_no), ''),
    nullif(btrim(k.whatsapp), ''),
    nullif(btrim(k.messenger_link), ''),
    (select coalesce(jsonb_agg(jsonb_build_object('cleaner_id', g.cleaner_id, 'full_name', g.full_name)
                              order by g.full_name), '[]'::jsonb)
       from public.get_cleaners_for_cleaning_job_id(j.id) g),
    (select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'name', ct.name, 'color', ct.color_motif)
                              order by ct.name), '[]'::jsonb)
       from public.cleaning_job_cleaning_types jct
       join public.cleaning_types ct on ct.id = jct.cleaning_type_id
      where jct.cleaning_job_id = j.id),
    (select coalesce(jsonb_agg(jsonb_build_object('rating', f.rating, 'feedback', f.feedback,
                                                  'created_at', f.created_at)
                              order by f.created_at desc, f.id), '[]'::jsonb)
       from public.get_client_feedbacks_for_cleaning_job_id(j.id) f),
    (select round(avg(f.rating), 1) from public.cleaning_feedbacks f
      where f.cleaning_job_id = j.id),
    j.cleaning_status_id,
    rj.recurring_type_id,
    rt.name,
    rt.color_motif,
    case
      when pi.id is null then 'no_invoice'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 'paid'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000005'
           or pi.paid_amount > 0 then 'partial'
      else 'awaiting_payment'
    end as payment_status,
    case
      when pi.id is null or pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then null
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 100
      when pi.paid_amount > 0 and pi.total > 0
        then greatest(1, least(99, round(pi.paid_amount / pi.total * 100)::integer))
      else 0
    end as payment_percent,
    pi.id as payment_invoice_id,
    pi.invoice_number as payment_invoice_number,
    pi.total as payment_invoice_total,
    pi.paid_amount as payment_paid_amount,
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rj.recurring_type_id
  left join lateral (
    select
      inv.id,
      inv.invoice_number,
      inv.invoice_status_id,
      inv.total,
      inv.paid_amount
    from public.invoice_cleaning_jobs icj
    join public.invoices inv on inv.id = icj.invoice_id
    where icj.cleaning_job_id = j.id
      and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
    order by
      case inv.invoice_status_id
        when '20000000-0000-0000-0000-000000000003' then 1
        when '20000000-0000-0000-0000-000000000005' then 2
        when '20000000-0000-0000-0000-000000000002' then 3
        else 4
      end,
      inv.invoice_date desc,
      inv.updated_at desc
    limit 1
  ) pi on true
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;
