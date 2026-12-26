-- 0099_cleaning_job_updates_status_tracking: reuse public.cleaning_job_updates to record when,
-- what, and who changed each cleaning job's status via triggers on public.cleaning_jobs (T3C-B120).

delete from public.cleaning_job_updates;

alter table public.cleaning_job_updates
  drop column description,
  add column old_status_id uuid null references public.cleaning_statuses (id),
  add column new_status_id uuid not null references public.cleaning_statuses (id),
  add column changed_by    uuid null references public.profiles (id) on delete set null,
  add constraint cleaning_job_updates_status_changed
    check (old_status_id is distinct from new_status_id);

create index cleaning_job_updates_job_created_at_idx
  on public.cleaning_job_updates (cleaning_job_id, created_at asc, id asc);

create index cleaning_job_updates_changed_by_idx
  on public.cleaning_job_updates (changed_by);


-- Append-only via triggers: authenticated roles can read; direct client writes are denied.
revoke insert, update, delete on public.cleaning_job_updates from authenticated;

drop policy if exists cleaning_job_updates_insert on public.cleaning_job_updates;
drop policy if exists cleaning_job_updates_update on public.cleaning_job_updates;
drop policy if exists cleaning_job_updates_delete on public.cleaning_job_updates;

update public.app_permissions
   set "read" = true, "create" = false, "update" = false, "delete" = false
 where resource = 'cleaning_job_updates';


-- Trigger function capturing initial status on INSERT and transitions on UPDATE OF cleaning_status_id.
create function public.record_cleaning_job_status_change()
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
    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, null, new.cleaning_status_id, v_actor, coalesce(new.created_at, now())
    );
    return new;
  end if;

  if tg_op = 'UPDATE' and new.cleaning_status_id is distinct from old.cleaning_status_id then
    insert into public.cleaning_job_updates (
      cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
    ) values (
      new.id, old.cleaning_status_id, new.cleaning_status_id, v_actor, now()
    );
  end if;

  return new;
end;
$$;

create trigger cleaning_jobs_record_initial_status
  after insert on public.cleaning_jobs
  for each row execute function public.record_cleaning_job_status_change();

create trigger cleaning_jobs_record_status_change
  after update of cleaning_status_id on public.cleaning_jobs
  for each row
  when (old.cleaning_status_id is distinct from new.cleaning_status_id)
  execute function public.record_cleaning_job_status_change();


-- Backfill one initial history entry for any pre-existing cleaning_jobs rows on hosted projects.
insert into public.cleaning_job_updates (
  cleaning_job_id, old_status_id, new_status_id, changed_by, created_at
)
select j.id, null, j.cleaning_status_id, null, j.created_at
  from public.cleaning_jobs j
 where not exists (
   select 1 from public.cleaning_job_updates u
    where u.cleaning_job_id = j.id
 );
