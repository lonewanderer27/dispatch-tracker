-- 0101_cancelled_cleaning_status_and_reschedule: add Cancelled cleaning status (...0005),
-- enforce transition and immutability rules across cleaning_jobs, child tables, and RPCs,
-- exclude Cancelled from get_cleaners_hours, add rescheduled_to_job_id, and add
-- reschedule_cancelled_cleaning_job (T3C-B122).

-- 1. Reference status row (runs on both local and hosted databases).
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000005', 'Cancelled', 'red', 5)
on conflict (id) do update
  set name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;

-- 2. Traceability and cancellation reason columns on cleaning_jobs.
alter table public.cleaning_jobs
  add column cancellation_reason   text null check (cancellation_reason is null or char_length(cancellation_reason) <= 500),
  add column rescheduled_to_job_id uuid null references public.cleaning_jobs (id) on delete set null,
  add constraint cleaning_jobs_rescheduled_to_not_self
    check (rescheduled_to_job_id is null or rescheduled_to_job_id <> id);

create unique index cleaning_jobs_rescheduled_to_job_id_uidx
  on public.cleaning_jobs (rescheduled_to_job_id)
  where rescheduled_to_job_id is not null;

-- 3. Trigger rules on public.cleaning_jobs:
--    - New jobs cannot start Cancelled, with cancellation_reason, or with rescheduled_to_job_id set.
--    - Cancelled jobs cannot be deleted or modified, except setting rescheduled_to_job_id once
--      from NULL via reschedule_cancelled_cleaning_job (app.rescheduling_job_id).
--    - Only Booked, Confirmed, or In Progress jobs can transition to Cancelled; non-cancelled jobs
--      cannot hold a cancellation_reason.
create function public.cleaning_jobs_enforce_cancelled_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id   constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
begin
  if tg_op = 'INSERT' then
    if new.cleaning_status_id = v_cancelled_id then
      raise exception 'A new cleaning job cannot be created as Cancelled'
        using errcode = '22023';
    end if;
    if new.cancellation_reason is not null then
      raise exception 'Only cancelled cleaning jobs can have a cancellation reason'
        using errcode = 'restrict_violation';
    end if;
    if new.rescheduled_to_job_id is not null then
      raise exception 'rescheduled_to_job_id cannot be set when creating a cleaning job'
        using errcode = 'restrict_violation';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.cleaning_status_id = v_cancelled_id then
      raise exception 'Cancelled cleaning jobs cannot be deleted'
        using errcode = 'restrict_violation';
    end if;
    return old;
  end if;

  -- UPDATE
  if old.cleaning_status_id = v_cancelled_id then
    if coalesce(current_setting('app.rescheduling_job_id', true), '') = old.id::text
       and old.rescheduled_to_job_id is null
       and new.rescheduled_to_job_id is not null
       and (to_jsonb(new) - 'rescheduled_to_job_id') is not distinct from (to_jsonb(old) - 'rescheduled_to_job_id') then
      return new;
    end if;
    raise exception 'Cancelled cleaning jobs cannot be modified'
      using errcode = 'restrict_violation';
  end if;

  if new.rescheduled_to_job_id is distinct from old.rescheduled_to_job_id then
    raise exception 'Only cancelled cleaning jobs can be rescheduled'
      using errcode = 'restrict_violation';
  end if;

  if new.cleaning_status_id <> v_cancelled_id and new.cancellation_reason is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason'
      using errcode = 'restrict_violation';
  end if;

  if new.cleaning_status_id = v_cancelled_id
     and old.cleaning_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger cleaning_jobs_enforce_cancelled_rules
  before insert or update or delete on public.cleaning_jobs
  for each row execute function public.cleaning_jobs_enforce_cancelled_rules();

-- 4. Block child-table writes on Cancelled cleaning jobs.
create function public.cleaning_job_children_block_cancelled()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_job_id       uuid;
  v_status_id    uuid;
begin
  if tg_op = 'DELETE' then
    v_job_id := old.cleaning_job_id;
  else
    v_job_id := new.cleaning_job_id;
  end if;

  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = v_job_id;

  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'UPDATE' and new.cleaning_job_id is distinct from old.cleaning_job_id then
    select j.cleaning_status_id
      into v_status_id
      from public.cleaning_jobs j
     where j.id = old.cleaning_job_id;
    if v_status_id = v_cancelled_id then
      raise exception 'Cancelled cleaning jobs cannot be modified'
        using errcode = 'restrict_violation';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger cleaning_job_assignments_block_cancelled
  before insert or update or delete on public.cleaning_job_assignments
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_cleaning_types_block_cancelled
  before insert or update or delete on public.cleaning_job_cleaning_types
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_areas_block_cancelled
  before insert or update or delete on public.cleaning_job_areas
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_items_block_cancelled
  before insert or update or delete on public.cleaning_job_items
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_feedbacks_block_cancelled
  before insert or update or delete on public.cleaning_feedbacks
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger recurring_cleaning_jobs_block_cancelled
  before insert or update or delete on public.recurring_cleaning_jobs
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger invoice_cleaning_jobs_block_cancelled
  before insert or update on public.invoice_cleaning_jobs
  for each row execute function public.cleaning_job_children_block_cancelled();

-- 5. Update existing mutation RPCs with explicit 22023 messages for Cancelled rules.
drop function if exists public.set_cleaning_job_status(uuid, uuid, uuid);

create function public.set_cleaning_job_status(
  p_job_id              uuid,
  p_expected_status_id  uuid,
  p_new_status_id       uuid,
  p_cancellation_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booked_id         constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id      constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id        constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id      constant uuid := '10000000-0000-0000-0000-000000000005';
  v_current_status_id uuid;
  v_reason            text;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cleaning_statuses where id = p_new_status_id) then
    raise exception 'That status does not exist' using errcode = '23503';
  end if;

  v_reason := nullif(trim(coalesce(p_cancellation_reason, '')), '');
  if char_length(coalesce(v_reason, '')) > 500 then
    raise exception 'Cancellation reason can be at most 500 characters' using errcode = '22023';
  end if;
  if p_new_status_id <> v_cancelled_id and v_reason is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason' using errcode = '22023';
  end if;

  select j.cleaning_status_id
    into v_current_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found or v_current_status_id is distinct from p_expected_status_id then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_current_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  if p_new_status_id = v_cancelled_id
     and v_current_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled' using errcode = '22023';
  end if;

  update public.cleaning_jobs
     set cleaning_status_id  = p_new_status_id,
         cancellation_reason = case when p_new_status_id = v_cancelled_id then v_reason else null end
   where id = p_job_id
     and cleaning_status_id = p_expected_status_id;
end;
$$;

revoke execute on function public.set_cleaning_job_status(uuid, uuid, uuid, text) from public, anon;
grant  execute on function public.set_cleaning_job_status(uuid, uuid, uuid, text) to authenticated;

create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booked_id         constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id      constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id        constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id      constant uuid := '10000000-0000-0000-0000-000000000005';
  v_client_id         uuid;
  v_company_id        uuid;
  v_current_status_id uuid;
  v_status_id         uuid;
  v_schedule          timestamptz;
  v_est_hours         numeric;
  v_rate              numeric;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_new_ids           uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select j.client_id, cl.company_id, j.cleaning_status_id
    into v_client_id, v_company_id, v_current_status_id
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_current_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  v_schedule          := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id         := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_est_hours         := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate              := nullif(p_payload ->> 'rate', '')::numeric;
  v_contact_id        := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id       := nullif(p_payload ->> 'property_id', '')::uuid;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from    := public.parse_iso_date_param(p_payload ->> 'effective_from', 'Effective start date');
  v_effective_to      := public.parse_iso_date_param(p_payload ->> 'effective_to', 'Effective end date');

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_est_hours is null or v_est_hours < 1 or v_est_hours > 24 or v_est_hours <> trunc(v_est_hours) then
    raise exception 'Estimated hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 or v_rate > 99999999.99 then
    raise exception 'The rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if v_recurring_type_id is null and (v_effective_from is not null or v_effective_to is not null) then
    raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
  end if;
  if v_recurring_type_id is not null
     and not exists (select 1 from public.recurring_types where id = v_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  if v_status_id is null
     or not exists (select 1 from public.cleaning_statuses where id = v_status_id) then
    raise exception 'That status is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_status_id = v_cancelled_id
     and v_current_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_payload ->> 'cancellation_reason', ''))) > 500 then
    raise exception 'Cancellation reason can be at most 500 characters' using errcode = '22023';
  end if;
  if v_status_id <> v_cancelled_id
     and nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '') is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason' using errcode = '22023';
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if v_property_id is null
     or not exists (
       select 1 from public.properties where id = v_property_id and client_id = v_client_id
     ) then
    raise exception 'That property does not belong to this client. Pick the property again.'
      using errcode = '23503';
  end if;
  if v_contact_id is null then
    raise exception 'Choose the contact' using errcode = '22023';
  end if;
  if not exists (
       select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
     ) then
    raise exception 'That contact does not belong to this client. Pick the contact again.'
      using errcode = '23503';
  end if;

  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(v_cleaner_ids) as c
   where not exists (
     select 1 from public.cleaning_job_assignments a
      where a.cleaning_job_id = p_job_id and a.cleaner_id = c
   );
  if cardinality(v_new_ids) > 0 then
    perform 1
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids)
       for share;
    select count(*) into v_found
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids);
    if v_found <> cardinality(v_new_ids) then
      raise exception 'Some cleaners do not work for this company. Remove them and try again.'
        using errcode = '23503';
    end if;
  end if;

  update public.cleaning_jobs
     set schedule           = v_schedule,
         cleaning_status_id = v_status_id,
         property_id        = v_property_id,
         contact_id         = v_contact_id,
         est_hours          = v_est_hours::integer,
         cleaners_needed    = greatest(1, cardinality(v_cleaner_ids)),
         rate                = v_rate,
         description         = nullif(trim(p_payload ->> 'notes'), ''),
         pets                = nullif(trim(p_payload ->> 'pets'), ''),
         cancellation_reason = case
           when v_status_id = v_cancelled_id then nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '')
           else null
         end
   where id = p_job_id;

  delete from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_job_id and not (t.cleaning_type_id = any(v_type_ids));
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
    select p_job_id, type_id from unnest(v_type_ids) as type_id
    on conflict (cleaning_job_id, cleaning_type_id) do nothing;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id and not (a.cleaner_id = any(v_cleaner_ids));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;

  if v_recurring_type_id is null then
    if exists (select 1 from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id) then
      if not public.has_permission('recurring_cleaning_jobs', 'delete') then
        raise exception 'You do not have permission to remove recurring settings' using errcode = '42501';
      end if;
      delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
    end if;
  else
    if not public.has_permission('recurring_cleaning_jobs', 'create')
       or not public.has_permission('recurring_cleaning_jobs', 'update') then
      raise exception 'You do not have permission to change recurring settings' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (p_job_id, v_recurring_type_id, v_effective_period)
    on conflict (cleaning_job_id) do update
      set recurring_type_id = excluded.recurring_type_id,
          effective_period  = excluded.effective_period;
  end if;

  return p_job_id;
end;
$$;

create or replace function public.set_cleaning_job_cleaners(
  p_job_id               uuid,
  p_expected_cleaner_ids uuid[],
  p_cleaner_ids          uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_company_id   uuid;
  v_status_id    uuid;
  v_new_ids      uuid[];
  v_found        integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select c.company_id, j.cleaning_status_id
    into v_company_id, v_status_id
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  if (select coalesce(array_agg(a.cleaner_id order by a.cleaner_id), '{}'::uuid[])
        from public.cleaning_job_assignments a where a.cleaning_job_id = p_job_id)
     is distinct from
     (select coalesce(array_agg(c order by c), '{}'::uuid[])
        from unnest(coalesce(p_expected_cleaner_ids, '{}'::uuid[])) as c) then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as c
   where not exists (
     select 1 from public.cleaning_job_assignments a
      where a.cleaning_job_id = p_job_id and a.cleaner_id = c
   );
  if cardinality(v_new_ids) > 0 then
    perform 1
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids)
       for share;
    select count(*) into v_found
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids);
    if v_found <> cardinality(v_new_ids) then
      raise exception 'Some cleaners do not work for this company. Remove them and try again.'
        using errcode = '23503';
    end if;
  end if;

  update public.cleaning_jobs
     set cleaners_needed = greatest(1, cardinality(coalesce(p_cleaner_ids, '{}'::uuid[])))
   where id = p_job_id;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id
     and not (a.cleaner_id = any(coalesce(p_cleaner_ids, '{}'::uuid[])));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;
end;
$$;

create or replace function public.set_cleaning_job_cleaning_types(
  p_job_id            uuid,
  p_expected_type_ids uuid[],
  p_type_ids          uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_status_id    uuid;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;
  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;
  if (select coalesce(array_agg(t.cleaning_type_id order by t.cleaning_type_id), '{}'::uuid[])
        from public.cleaning_job_cleaning_types t where t.cleaning_job_id = p_job_id)
     is distinct from
     (select coalesce(array_agg(c order by c), '{}'::uuid[])
        from unnest(coalesce(p_expected_type_ids, '{}'::uuid[])) as c) then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if cardinality(coalesce(p_type_ids, '{}'::uuid[])) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  if (select count(*) from public.cleaning_types where id = any(p_type_ids)) <> cardinality(p_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  delete from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_job_id and not (t.cleaning_type_id = any(p_type_ids));
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
    select p_job_id, type_id from unnest(p_type_ids) as type_id
    on conflict (cleaning_job_id, cleaning_type_id) do nothing;
end;
$$;

create or replace function public.set_cleaning_job_recurring_settings(
  p_job_id            uuid,
  p_recurring_type_id uuid default null,
  p_effective_from    text default null,
  p_effective_to      text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_status_id        uuid;
  v_effective_from   date;
  v_effective_to     date;
  v_effective_period daterange;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  v_effective_from := public.parse_iso_date_param(p_effective_from, 'Effective start date');
  v_effective_to   := public.parse_iso_date_param(p_effective_to, 'Effective end date');

  if p_recurring_type_id is null then
    if v_effective_from is not null or v_effective_to is not null then
      raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
    end if;
    if exists (select 1 from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id) then
      if not public.has_permission('recurring_cleaning_jobs', 'delete') then
        raise exception 'You do not have permission to remove recurring settings' using errcode = '42501';
      end if;
      delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
    end if;
    return;
  end if;

  if not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change recurring settings' using errcode = '42501';
  end if;

  if not exists (select 1 from public.recurring_types where id = p_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  v_effective_period := case
    when v_effective_from is null and v_effective_to is null then null
    when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
    when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
    else daterange(v_effective_from, v_effective_to, '[]')
  end;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
  values (p_job_id, p_recurring_type_id, v_effective_period)
  on conflict (cleaning_job_id) do update
    set recurring_type_id = excluded.recurring_type_id,
        effective_period  = excluded.effective_period;
end;
$$;

create or replace function public.schedule_next_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to schedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The next cleaning date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs must be rescheduled instead of duplicated'
      using errcode = '22023';
  end if;

  if p_schedule <= v_src.schedule then
    raise exception 'The next cleaning date and time must be after the current cleaning job'
      using errcode = '22023';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id
     for update of r;
  if not found then
    raise exception 'That cleaning job is not marked as recurring' using errcode = '22023';
  end if;

  if v_rec.next_cleaning_job_id is not null then
    raise exception 'The next cleaning job has already been scheduled' using errcode = '23505';
  end if;

  v_effective_period := v_rec.effective_period;
  if v_rec.effective_period is not null then
    v_schedule_date := (p_schedule at time zone v_tz)::date;
    v_lower_inc := case
      when lower_inf(v_rec.effective_period) then null
      when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
      else lower(v_rec.effective_period) + 1
    end;
    v_upper_inc := case
      when upper_inf(v_rec.effective_period) then null
      when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
      else upper(v_rec.effective_period) - 1
    end;

    if v_lower_inc is not null and v_schedule_date < v_lower_inc then
      v_lower_inc := v_schedule_date;
    end if;
    if v_upper_inc is not null and v_schedule_date > v_upper_inc then
      v_upper_inc := v_schedule_date;
    end if;

    v_effective_period := case
      when v_lower_inc is null and v_upper_inc is null then null
      when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
      when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
      else daterange(v_lower_inc, v_upper_inc, '[]')
    end;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.est_hours,
    1,
    v_src.rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
  values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);

  update public.recurring_cleaning_jobs
     set next_cleaning_job_id = v_new_id,
         effective_period     = v_effective_period
   where id = v_rec.id;

  return v_new_id;
end;
$$;

-- 6. New RPC: reschedule a Cancelled cleaning job once into a new Booked job (cleaners unassigned).
create function public.reschedule_cancelled_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_has_rec          boolean := false;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to reschedule cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The rescheduled date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id <> v_cancelled_id then
    raise exception 'Only cancelled cleaning jobs can be rescheduled' using errcode = '22023';
  end if;

  if v_src.rescheduled_to_job_id is not null then
    raise exception 'This cancelled cleaning job has already been rescheduled' using errcode = '23505';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id;
  v_has_rec := found;

  if v_has_rec and not public.has_permission('recurring_cleaning_jobs', 'create') then
    raise exception 'You do not have permission to reschedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.est_hours,
    1,
    v_src.rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  if v_has_rec then
    v_effective_period := v_rec.effective_period;
    if v_rec.effective_period is not null then
      v_schedule_date := (p_schedule at time zone v_tz)::date;
      v_lower_inc := case
        when lower_inf(v_rec.effective_period) then null
        when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
        else lower(v_rec.effective_period) + 1
      end;
      v_upper_inc := case
        when upper_inf(v_rec.effective_period) then null
        when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
        else upper(v_rec.effective_period) - 1
      end;

      if v_lower_inc is not null and v_schedule_date < v_lower_inc then
        v_lower_inc := v_schedule_date;
      end if;
      if v_upper_inc is not null and v_schedule_date > v_upper_inc then
        v_upper_inc := v_schedule_date;
      end if;

      v_effective_period := case
        when v_lower_inc is null and v_upper_inc is null then null
        when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
        when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
        else daterange(v_lower_inc, v_upper_inc, '[]')
      end;
    end if;

    insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
    values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);
  end if;

  perform set_config('app.rescheduling_job_id', p_source_job_id::text, true);
  update public.cleaning_jobs
     set rescheduled_to_job_id = v_new_id
   where id = p_source_job_id;
  perform set_config('app.rescheduling_job_id', '', true);

  return v_new_id;
end;
$$;

revoke execute on function public.reschedule_cancelled_cleaning_job(uuid, timestamptz, text) from public, anon;
grant  execute on function public.reschedule_cancelled_cleaning_job(uuid, timestamptz, text) to authenticated;

-- 7. Exclude Cancelled jobs from cleaner capacity hours and utilization.
create or replace function public.get_cleaners_hours(
  p_date_from           date,
  p_date_to             date,
  p_time_zone           text   default 'America/Edmonton',
  p_cleaning_status_ids uuid[] default null
)
returns table (
  cleaner_id      uuid,
  hours_by_status jsonb,
  utilization     numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_tz           text := coalesce(p_time_zone, 'America/Edmonton');
  v_from         timestamptz;
  v_to           timestamptz;
begin
  if p_date_from is null or p_date_to is null then
    raise exception 'Date range start and end are required' using errcode = '22004';
  end if;

  if p_date_from > p_date_to then
    raise exception 'date range starts after it ends' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_from := p_date_from::timestamp at time zone v_tz;
  v_to   := (p_date_to + 1)::timestamp at time zone v_tz;

  return query
  with active_hours as (
    select distinct on (ch.cleaner_id)
      ch.cleaner_id,
      ch.hours
    from public.cleaners_hours ch
    where ch.effective_period && daterange(p_date_from, p_date_to, '[]')
    order by
      ch.cleaner_id,
      (ch.effective_period @> p_date_from) desc,
      lower(ch.effective_period) asc nulls first
  ),
  job_hours_by_status as (
    select
      a.cleaner_id,
      s.name as status_name,
      coalesce(sum(j.est_hours), 0)::integer as hours
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    where j.schedule >= v_from
      and j.schedule < v_to
      and s.id <> v_cancelled_id
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
    group by a.cleaner_id, s.name
  ),
  cleaner_status_totals as (
    select
      c.id as cleaner_id,
      coalesce(
        jsonb_object_agg(s.name, coalesce(jhs.hours, 0)),
        '{}'::jsonb
      ) as hours_by_status,
      coalesce(sum(jhs.hours), 0)::integer as total_hours
    from public.cleaners c
    join public.cleaning_statuses s on s.id <> v_cancelled_id
    left join job_hours_by_status jhs
      on jhs.cleaner_id = c.id
     and jhs.status_name = s.name
    group by c.id
  )
  select
    cst.cleaner_id,
    cst.hours_by_status,
    case
      when ah.hours is null then null::numeric
      when ah.hours = 0 then case when cst.total_hours > 0 then 100::numeric else 0::numeric end
      else least(
        100::numeric,
        round((cst.total_hours::numeric * 100) / ah.hours, 2)
      )
    end as utilization
  from cleaner_status_totals cst
  left join active_hours ah on ah.cleaner_id = cst.cleaner_id
  order by cst.cleaner_id;
end;
$$;

-- 8. Return rescheduled_to_job_id in get_cleaning_jobs so the list knows whether a cancelled job was already rescheduled.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]);

create function public.get_cleaning_jobs(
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
  cancellation_reason    text,
  rescheduled_to_job_id  uuid,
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
    j.cancellation_reason,
    j.rescheduled_to_job_id,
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

revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) to authenticated;
