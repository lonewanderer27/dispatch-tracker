# T3C-B111 Recurring cleaning jobs schema, colors, and RPCs

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Repeat customers (`Recurring`, `Weekly`, `Bi-Weekly`, `Monthly`) need database tables and RPCs so a cleaning job can be tagged with a recurrence cadence and optional `effective_period`, duplicated atomically to its next date (with cleaners left unassigned), and filtered/displayed in `get_cleaning_jobs` (for frontend tickets `T3C-F112` and `T3C-F113`).

## Facts (verified 2026-12-22)

1. Last migration in `supabase/migrations/`: `0090_company_billing_details_name.sql`. Next free numbers: `0091`, `0092`.
2. `supabase/migrations/0029_color_motifs.sql` defines `public.color_motifs()` (`'default'`, `'magenta'`, `'red'`, `'volcano'`, `'orange'`, `'gold'`, `'lime'`, `'green'`, `'cyan'`, `'blue'`, `'geekblue'`, `'purple'`) and uses `constraint <table>_color_motif_valid check (color_motif = any (public.color_motifs()))`.
3. `supabase/tests/database/color_motifs.test.sql` line 21 checks `select conrelid::regclass::text from pg_constraint where conname like '%\_color\_motif\_valid' and contype = 'c' and pg_get_constraintdef(oid) like '%color_motifs()%'` against `('companies'), ('cleaning_types'), ('cleaning_statuses')`. Adding `recurring_types_color_motif_valid` requires updating that assertion in `color_motifs.test.sql`.
4. `supabase/tests/database/rbac.test.sql` fails if any table in `public` lacks `app_permissions` rows for all three roles (`Admin`, `User`, `Super Admin`).
5. `supabase/migrations/0003_roles.sql` seeds fixed lookup rows directly in the migration so both local `db:reset` and hosted environments have them.
6. Latest `create_cleaning_job(jsonb)` is in `supabase/migrations/0064_create_cleaning_job_channels.sql`; latest `update_cleaning_job(uuid, jsonb)` is in `supabase/migrations/0050_update_cleaning_job.sql`; latest `get_cleaning_jobs` (17 parameters) is in `supabase/migrations/0080_invoices_ui_helpers.sql`.
7. `supabase/migrations/0022_cleaning_jobs.sql` sets `Booked` default status `'10000000-0000-0000-0000-000000000001'`.
8. Last architecture doc in `docs/architecture/`: `0024-Subcontractor-Relationship-And-Profile-Company.md`. Next free number: `0025`.

## Decisions already made (do not reopen)

- **`recurring_types` table** (`id`, `code`, `name`, `color_motif`, `sort_order`), seeded in migration `0091` with fixed UUIDs `40000000-0000-0000-0000-000000000001..04`:
  - `Recurring` (`code: 'recurring'`, `color_motif: 'gold'`, `sort_order: 1`) — repeat customer with no definite next date.
  - `Weekly` (`code: 'weekly'`, `color_motif: 'cyan'`, `sort_order: 2`)
  - `Bi-Weekly` (`code: 'bi_weekly'`, `color_motif: 'geekblue'`, `sort_order: 3`)
  - `Monthly` (`code: 'monthly'`, `color_motif: 'purple'`, `sort_order: 4`)
  - Admin and Super Admin read/write; User reads only.
- **`recurring_cleaning_jobs` table** (`id`, `cleaning_job_id` unique `on delete cascade`, `series_id uuid not null default gen_random_uuid()`, `recurring_type_id` `references recurring_types(id)`, `effective_period daterange` nullable `check (effective_period is null or not isempty(effective_period))`, `next_cleaning_job_id` nullable `references cleaning_jobs(id) on delete set null`, `created_at`). Admin and Super Admin read/write; User reads only.
- **Why both `series_id` and `next_cleaning_job_id` (Option A over a separate `recurring_series` table):**
  - `series_id` groups all occurrences in one family (`WHERE series_id = ...`) for future series-history views without recursive queries.
  - `next_cleaning_job_id` guarantees 1:1 follow-up locking (preventing concurrent double-scheduling even if a follow-up clean is rescheduled earlier).
  - Storing `recurring_type_id` and `effective_period` per job row preserves historical cadence accurately when a customer switches cadence mid-year (e.g., `Weekly` → `Bi-Weekly`) and updates `update_cleaning_job` cleanly without series-level UI ambiguity.
- **`create_cleaning_job` & `update_cleaning_job`** accept optional `recurring_type_id`, `effective_from`, `effective_to` in `p_payload`. When `recurring_type_id` is absent or null, `create_cleaning_job` creates no `recurring_cleaning_jobs` row and `update_cleaning_job` deletes any existing row for that job. When present, `effective_period` is `[from, to]` inclusive if both bounds are set, `[from,)` if only `from` is set, `(,to]` if only `to` is set, or `null` if neither is set; `update_cleaning_job` preserves any existing `series_id` and `next_cleaning_job_id` (or generates a fresh `series_id` via column default when newly tagged).
- **`schedule_next_cleaning_job(p_source_job_id uuid, p_schedule timestamptz)`** duplicates the source recurring job into a new `Booked` row at `p_schedule` (copying `client_id`, `property_id`, `contact_id`, `est_hours`, `rate`, `pets`, `description`, and `cleaning_job_cleaning_types`), leaves cleaners unassigned (`cleaners_needed = 1`, zero `cleaning_job_assignments` rows), copies `series_id`, `recurring_type_id`, and `effective_period` onto the new job's `recurring_cleaning_jobs` row, and sets `next_cleaning_job_id` on the source row. Rejects if `next_cleaning_job_id` is already set (`23505`).
- **`get_cleaning_jobs`** adds optional trailing parameter `p_recurring_type_ids uuid[] default null` (keeping existing callers backwards-compatible) and returns `recurring_type_id uuid`, `recurring_type_name text`, `recurring_type_color text` via `left join public.recurring_cleaning_jobs` and `left join public.recurring_types`.

### Open questions (do not block)

- None.

## Out of scope

- Any `src/` UI, hooks, or component changes (covered by `T3C-F112` and `T3C-F113`). Only `src/types/database.types.ts` (via `pnpm db:reset`) and the `Omit` list on `CleaningJobListRow` in `src/types/db.ts` (so existing frontend tests keep typechecking before `T3C-F113` exposes the new columns) are updated.

---

## Steps

### Phase 1: Schema, color motifs, and table pgTAP tests

0. **Baseline.** Run `git status --short`. Expect only unrelated files or clean tree.

1. **Create migration `supabase/migrations/0091_recurring_cleaning_jobs.sql`.**

```sql
-- 0091_recurring_cleaning_jobs: recurrence cadences (with color_motif) and per-job recurrence links.

create table public.recurring_types (
  id          uuid primary key default gen_random_uuid(),
  code        text not null check (char_length(trim(code)) > 0),
  name        text not null check (char_length(trim(name)) > 0),
  color_motif text not null default 'default'
    constraint recurring_types_color_motif_valid
    check (color_motif = any (public.color_motifs())),
  sort_order  integer not null,
  constraint recurring_types_code_key unique (code),
  constraint recurring_types_name_key unique (name)
);

-- Fixed ids, codes and motif colours: both local and hosted environments rely on them.
insert into public.recurring_types (id, code, name, color_motif, sort_order) values
  ('40000000-0000-0000-0000-000000000001', 'recurring', 'Recurring', 'gold',     1),
  ('40000000-0000-0000-0000-000000000002', 'weekly',    'Weekly',    'cyan',     2),
  ('40000000-0000-0000-0000-000000000003', 'bi_weekly', 'Bi-Weekly', 'geekblue', 3),
  ('40000000-0000-0000-0000-000000000004', 'monthly',   'Monthly',   'purple',   4)
on conflict (id) do update
  set code        = excluded.code,
      name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;

alter table public.recurring_types enable row level security;

revoke all on public.recurring_types from anon, authenticated;
grant select, insert, update, delete on public.recurring_types to authenticated;

create policy recurring_types_select
  on public.recurring_types for select to authenticated
  using ((select public.has_permission('recurring_types', 'read')));

create policy recurring_types_insert
  on public.recurring_types for insert to authenticated
  with check ((select public.has_permission('recurring_types', 'create')));

create policy recurring_types_update
  on public.recurring_types for update to authenticated
  using ((select public.has_permission('recurring_types', 'update')))
  with check ((select public.has_permission('recurring_types', 'update')));

create policy recurring_types_delete
  on public.recurring_types for delete to authenticated
  using ((select public.has_permission('recurring_types', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'recurring_types', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'recurring_types', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'recurring_types', true, true,  true,  true);

create table public.recurring_cleaning_jobs (
  id                   uuid primary key default gen_random_uuid(),
  cleaning_job_id      uuid not null references public.cleaning_jobs (id) on delete cascade,
  series_id            uuid not null default gen_random_uuid(),
  recurring_type_id    uuid not null references public.recurring_types (id),
  effective_period     daterange null check (effective_period is null or not isempty(effective_period)),
  next_cleaning_job_id uuid null references public.cleaning_jobs (id) on delete set null,
  created_at           timestamptz not null default now(),
  constraint recurring_cleaning_jobs_cleaning_job_id_key unique (cleaning_job_id),
  constraint recurring_cleaning_jobs_not_self
    check (next_cleaning_job_id is null or next_cleaning_job_id <> cleaning_job_id)
);

create index recurring_cleaning_jobs_series_id_idx on public.recurring_cleaning_jobs (series_id);
create index recurring_cleaning_jobs_type_id_idx on public.recurring_cleaning_jobs (recurring_type_id);
create index recurring_cleaning_jobs_next_job_id_idx on public.recurring_cleaning_jobs (next_cleaning_job_id);

alter table public.recurring_cleaning_jobs enable row level security;

revoke all on public.recurring_cleaning_jobs from anon, authenticated;
grant select, insert, update, delete on public.recurring_cleaning_jobs to authenticated;

create policy recurring_cleaning_jobs_select
  on public.recurring_cleaning_jobs for select to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'read')));

create policy recurring_cleaning_jobs_insert
  on public.recurring_cleaning_jobs for insert to authenticated
  with check ((select public.has_permission('recurring_cleaning_jobs', 'create')));

create policy recurring_cleaning_jobs_update
  on public.recurring_cleaning_jobs for update to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'update')))
  with check ((select public.has_permission('recurring_cleaning_jobs', 'update')));

create policy recurring_cleaning_jobs_delete
  on public.recurring_cleaning_jobs for delete to authenticated
  using ((select public.has_permission('recurring_cleaning_jobs', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'recurring_cleaning_jobs', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'recurring_cleaning_jobs', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'recurring_cleaning_jobs', true, true,  true,  true);
```

2. **Update `supabase/tests/database/color_motifs.test.sql` to include `recurring_types`.**
   - Find (anchor line `  $$values ('companies'), ('cleaning_types'), ('cleaning_statuses')$$,`):
```sql
  $$values ('companies'), ('cleaning_types'), ('cleaning_statuses')$$,
```
   - Replace with:
```sql
  $$values ('companies'), ('cleaning_types'), ('cleaning_statuses'), ('recurring_types')$$,
```

3. **Create pgTAP tests `supabase/tests/database/recurring_cleaning_jobs.test.sql`.**

```sql
-- pgTAP: recurring_types (including color_motif) and recurring_cleaning_jobs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

select results_eq(
  $$select code, color_motif from public.recurring_types order by sort_order$$,
  $$values ('recurring', 'gold'), ('weekly', 'cyan'), ('bi_weekly', 'geekblue'), ('monthly', 'purple')$$,
  'the four recurring_types and their color_motifs are seeded in order'
);

select throws_ok(
  $$insert into public.recurring_types (code, name, color_motif, sort_order)
    values ('bad', 'Bad', 'pink', 99)$$,
  '23514', null, 'recurring_types rejects color_motif outside color_motifs()'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50),
  ('f0000000-0000-0000-0000-000000000002', '2026-01-17 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50);

select ok((select relrowsecurity from pg_class where oid = 'public.recurring_types'::regclass), 'recurring_types has RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.recurring_cleaning_jobs'::regclass), 'recurring_cleaning_jobs has RLS');

set local role anon;
select throws_ok($$select count(*) from public.recurring_types$$, '42501', null, 'anon cannot read recurring_types');
select throws_ok($$select count(*) from public.recurring_cleaning_jobs$$, '42501', null, 'anon cannot read recurring_cleaning_jobs');
reset role;

-- Alice (User): read only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok((select count(*) from public.recurring_types) = 4, 'User can read recurring_types');
select ok(
  (select series_id is not null from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  'series_id is generated automatically when omitted'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'User cannot insert recurring_cleaning_jobs'
);
reset role;

-- Carol (Admin): full write, constraints enforced.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period, next_cleaning_job_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '[2026-01-01,2026-03-31]', 'f0000000-0000-0000-0000-000000000002')$$,
  'Admin can insert recurring_cleaning_jobs'
);
select ok(
  (select series_id is not null from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  'series_id is generated automatically when omitted'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003')$$,
  '23505', null, 'at most one recurring_cleaning_jobs row per cleaning_job_id'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, next_cleaning_job_id)
    values ('f0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002')$$,
  '23514', null, 'next_cleaning_job_id cannot equal cleaning_job_id'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values ('f0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'empty')$$,
  '23514', null, 'empty effective_period is rejected'
);
select lives_ok(
  $$insert into public.recurring_types (code, name, sort_order) values ('custom', 'Custom', 99)$$,
  'default color_motif is applied when omitted'
);
reset role;

delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000002';
select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  null::uuid,
  'deleting next job clears next_cleaning_job_id'
);
delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001';
select is(
  (select count(*) from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  0::bigint,
  'deleting source job cascades to recurring_cleaning_jobs'
);

select * from finish();
rollback;
```

**Gate (Phase 1):** `pnpm db:reset && pnpm test:db`
**Expect:** `src/types/database.types.ts` includes `recurring_types` (with `color_motif`) and `recurring_cleaning_jobs`; `pnpm test:db` outputs `Result: PASS` across all suites including `rbac.test.sql`, `color_motifs.test.sql`, and `recurring_cleaning_jobs.test.sql`.

---

### Phase 2: RPCs (`create_cleaning_job`, `update_cleaning_job`, `schedule_next_cleaning_job`, `get_cleaning_jobs`) and pgTAP tests

4. **Create migration `supabase/migrations/0092_recurring_job_rpcs.sql`.**

```sql
-- 0092_recurring_job_rpcs: persist recurring_cleaning_jobs in create_cleaning_job and
-- update_cleaning_job, add schedule_next_cleaning_job, and extend get_cleaning_jobs with
-- recurring_type display columns and p_recurring_type_ids filter.

create or replace function public.create_cleaning_job(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client            jsonb := p_payload -> 'client';
  v_contact           jsonb := p_payload -> 'contact';
  v_property          jsonb := p_payload -> 'property';
  v_company_id        uuid;
  v_schedule          timestamptz;
  v_est_hours         numeric;
  v_rate              numeric;
  v_sqft              double precision;
  v_name              text;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
  v_client_id         uuid;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_job_id            uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create') then
    raise exception 'You do not have permission to create cleaning jobs' using errcode = '42501';
  end if;

  v_company_id := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_est_hours := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate := nullif(p_payload ->> 'rate', '')::numeric;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from := nullif(p_payload ->> 'effective_from', '')::date;
  v_effective_to := nullif(p_payload ->> 'effective_to', '')::date;

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_company_id is null
     or not exists (select 1 from public.companies where id = v_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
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

  if v_recurring_type_id is not null then
    if not public.has_permission('recurring_cleaning_jobs', 'create') then
      raise exception 'You do not have permission to create recurring cleaning jobs' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  perform 1
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids)
   for share;
  select count(*) into v_found
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids);
  if v_found <> cardinality(v_cleaner_ids) then
    raise exception 'Some cleaners do not work for this company any more. Remove them and try again.'
      using errcode = '23503';
  end if;

  if nullif(v_client ->> 'id', '') is not null then
    v_client_id := (v_client ->> 'id')::uuid;
    if not exists (
      select 1 from public.clients where id = v_client_id and company_id = v_company_id
    ) then
      raise exception 'That client is not in the chosen company. Pick the client again.'
        using errcode = '23503';
    end if;
  else
    v_name := trim(v_client ->> 'name');
    if nullif(v_name, '') is null then
      raise exception 'The client name is required' using errcode = '22023';
    end if;
    if char_length(v_name) > 201 then
      raise exception 'The client name is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.clients
       where company_id = v_company_id and lower(btrim(name)) = lower(btrim(v_name))
    ) then
      raise exception 'A client with this name already exists for this company. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.clients (company_id, name)
    values (v_company_id, v_name)
    returning id into v_client_id;
  end if;

  if nullif(v_contact ->> 'id', '') is not null then
    v_contact_id := (v_contact ->> 'id')::uuid;
    if not exists (
      select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
    ) then
      raise exception 'That contact does not belong to this client. Pick the contact again.'
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_contact ->> 'first_name'), '') is null
       or nullif(trim(v_contact ->> 'last_name'), '') is null then
      raise exception 'The contact name is required' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'first_name')) > 100
       or char_length(trim(v_contact ->> 'last_name')) > 100 then
      raise exception 'The contact name is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'contact_no')) > 50 then
      raise exception 'The contact number is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'messenger_link', ''))) > 500 then
      raise exception 'The Messenger link is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'whatsapp', ''))) > 50 then
      raise exception 'The WhatsApp number is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.contacts
       where client_id = v_client_id
         and lower(btrim(first_name)) = lower(btrim(v_contact ->> 'first_name'))
         and lower(btrim(last_name)) = lower(btrim(v_contact ->> 'last_name'))
         and coalesce(btrim(contact_no), '') = coalesce(btrim(v_contact ->> 'contact_no'), '')
    ) then
      raise exception 'This contact already exists for this client. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.contacts (client_id, first_name, last_name, contact_no, messenger_link, whatsapp)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      nullif(trim(v_contact ->> 'contact_no'), ''),
      nullif(trim(v_contact ->> 'messenger_link'), ''),
      nullif(trim(v_contact ->> 'whatsapp'), '')
    )
    returning id into v_contact_id;
  end if;

  if nullif(v_property ->> 'id', '') is not null then
    v_property_id := (v_property ->> 'id')::uuid;
    if not exists (
      select 1 from public.properties where id = v_property_id and client_id = v_client_id
    ) then
      raise exception 'That property does not belong to this client. Pick the property again.'
        using errcode = '23503';
    end if;
  else
    if nullif(v_property ->> 'property_type_id', '') is null then
      raise exception 'Choose the property type' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.property_types
       where id = (v_property ->> 'property_type_id')::uuid
    ) then
      raise exception 'That property type is no longer available' using errcode = '23503';
    end if;
    v_sqft := nullif(v_property ->> 'sqft', '')::double precision;
    if v_sqft is null or v_sqft <= 0 or v_sqft > 1000000 then
      raise exception 'Square feet must be from 1 to 1000000' using errcode = '22023';
    end if;
    if nullif(trim(v_property ->> 'address_line_1'), '') is null
       or nullif(trim(v_property ->> 'city'), '') is null
       or nullif(trim(v_property ->> 'province_state'), '') is null
       or nullif(trim(v_property ->> 'postal_code'), '') is null then
      raise exception 'The property address, city, province or state and postal code are required'
        using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'address_line_1')) > 200
       or char_length(trim(coalesce(v_property ->> 'address_line_2', ''))) > 200 then
      raise exception 'The property address is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'city')) > 100
       or char_length(trim(v_property ->> 'province_state')) > 100 then
      raise exception 'The city or province is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'postal_code')) > 20 then
      raise exception 'The postal code is too long' using errcode = '22023';
    end if;
    if upper(trim(coalesce(v_property ->> 'country_code', ''))) !~ '^[A-Z]{2}$' then
      raise exception 'Use the 2 letter country code, for example CA' using errcode = '22023';
    end if;
    if char_length(coalesce(v_property ->> 'parking_instructions', '')) > 1000 then
      raise exception 'Parking instructions can be at most 1000 characters' using errcode = '22023';
    end if;

    insert into public.properties (
      client_id, property_type_id, sqft, address_line_1, address_line_2, city,
      province_state, postal_code, country_code, parking_instructions
    )
    values (
      v_client_id,
      (v_property ->> 'property_type_id')::uuid,
      v_sqft,
      trim(v_property ->> 'address_line_1'),
      nullif(trim(v_property ->> 'address_line_2'), ''),
      trim(v_property ->> 'city'),
      trim(v_property ->> 'province_state'),
      trim(v_property ->> 'postal_code'),
      upper(trim(v_property ->> 'country_code')),
      nullif(trim(v_property ->> 'parking_instructions'), '')
    )
    returning id into v_property_id;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description, pets
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_est_hours::integer,
    greatest(1, cardinality(v_cleaner_ids)),
    v_rate,
    nullif(trim(p_payload ->> 'notes'), ''),
    nullif(trim(p_payload ->> 'pets'), '')
  )
  returning id into v_job_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_job_id, type_id from unnest(v_type_ids) as type_id;

  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
  select v_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id;

  if v_recurring_type_id is not null then
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (v_job_id, v_recurring_type_id, v_effective_period);
  end if;

  return v_job_id;
end;
$$;

revoke execute on function public.create_cleaning_job(jsonb) from public, anon;
grant  execute on function public.create_cleaning_job(jsonb) to authenticated;

create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client_id         uuid;
  v_company_id        uuid;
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

  select j.client_id, cl.company_id
    into v_client_id, v_company_id
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  v_schedule          := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id         := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_est_hours         := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate              := nullif(p_payload ->> 'rate', '')::numeric;
  v_contact_id        := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id       := nullif(p_payload ->> 'property_id', '')::uuid;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from    := nullif(p_payload ->> 'effective_from', '')::date;
  v_effective_to      := nullif(p_payload ->> 'effective_to', '')::date;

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
         rate               = v_rate,
         description        = nullif(trim(p_payload ->> 'notes'), ''),
         pets               = nullif(trim(p_payload ->> 'pets'), '')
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
    delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
  else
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

revoke execute on function public.update_cleaning_job(uuid, jsonb) from public, anon;
grant  execute on function public.update_cleaning_job(uuid, jsonb) to authenticated;

-- Duplicates a recurring cleaning job to p_schedule in one transaction: creates a Booked job with
-- the same client, property, contact, cleaning types, est_hours, rate, pets and notes, leaves
-- cleaners unassigned (cleaners_needed = 1), carries forward the recurring_cleaning_jobs settings
-- onto the new job, and links source.next_cleaning_job_id to the new job.
create or replace function public.schedule_next_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_src    record;
  v_rec    record;
  v_new_id uuid;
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

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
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
  values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_rec.effective_period);

  update public.recurring_cleaning_jobs
     set next_cleaning_job_id = v_new_id
   where id = v_rec.id;

  return v_new_id;
end;
$$;

revoke execute on function public.schedule_next_cleaning_job(uuid, timestamptz) from public, anon;
grant  execute on function public.schedule_next_cleaning_job(uuid, timestamptz) to authenticated;

-- Extend get_cleaning_jobs (from 0080) with recurring_type display columns and filter.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean);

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
  p_recurring_type_ids  uuid[]    default null
)
returns table (
  id                   uuid,
  schedule             timestamptz,
  rate                 numeric,
  pets                 text,
  description          text,
  status_name          text,
  client_id            uuid,
  client_name          text,
  company_id           uuid,
  company_name         text,
  company_color        text,
  status_color         text,
  address              text,
  contact_no           text,
  whatsapp             text,
  messenger_link       text,
  cleaners             jsonb,
  cleaning_types       jsonb,
  feedbacks            jsonb,
  avg_rating           numeric,
  status_id            uuid,
  recurring_type_id    uuid,
  recurring_type_name  text,
  recurring_type_color text,
  total_count          bigint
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
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'rating', 'rate') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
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
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rj.recurring_type_id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[]) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[]) to authenticated;
```

5. **Create pgTAP tests `supabase/tests/database/recurring_job_rpcs.test.sql`.**

```sql
-- pgTAP: recurring_cleaning_jobs via create_cleaning_job, update_cleaning_job,
-- schedule_next_cleaning_job, and get_cleaning_jobs recurring columns + filter.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.cleaning_types (id, name) values ('e1000000-0000-0000-0000-000000000001', 'Standard Clean');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaners (id, first_name, last_name) values ('a1000000-0000-0000-0000-000000000001', 'Pat', 'Cleaner');
insert into public.company_cleaners (company_id, cleaner_id) values ('c0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001');

set local role anon;
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', '2026-01-17 09:00+00')$$,
  '42501', null, 'anon cannot execute schedule_next_cleaning_job'
);
reset role;

-- Alice (User): refused.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', '2026-01-17 09:00+00')$$,
  '42501', null, 'User cannot execute schedule_next_cleaning_job'
);
reset role;

-- Carol (Admin): creates recurring job, schedules next, queries get_cleaning_jobs, updates, clears.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-01-10T09:00:00Z',
      'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
      'est_hours', 3, 'rate', 120,
      'effective_from', '2026-01-01'
    ))$$,
  '22023', null, 'effective period without recurring_type_id is rejected'
);

select set_config(
  'test.src_job_id',
  public.create_cleaning_job(jsonb_build_object(
    'schedule', '2026-01-10T09:00:00Z',
    'company_id', 'c0000000-0000-0000-0000-000000000001',
    'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
    'cleaner_ids', array['a1000000-0000-0000-0000-000000000001'],
    'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
    'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
    'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
    'est_hours', 3, 'rate', 120, 'notes', 'Use side door', 'pets', 'Dog',
    'recurring_type_id', '40000000-0000-0000-0000-000000000002',
    'effective_from', '2026-01-01', 'effective_to', '2026-03-31'
  ))::text,
  true
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  '[2026-01-01,2026-04-01)'::daterange,
  'create_cleaning_job saves recurring_cleaning_jobs with inclusive range'
);

select set_config(
  'test.next_job_id',
  public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, '2026-01-17T09:00:00Z')::text,
  true
);

select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  current_setting('test.next_job_id')::uuid,
  'schedule_next_cleaning_job links source.next_cleaning_job_id'
);

select is(
  (select count(*) from public.cleaning_job_assignments where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  0::bigint,
  'scheduled next job leaves cleaners unassigned'
);

select is(
  (select count(*) from public.cleaning_job_cleaning_types where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  1::bigint,
  'scheduled next job copies cleaning types'
);

select is(
  (select recurring_type_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  '40000000-0000-0000-0000-000000000002'::uuid,
  'scheduled next job carries recurring_type_id forward'
);

select is(
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  'scheduled next job copies series_id from the source job'
);

select throws_ok(
  $$select public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, '2026-01-24T09:00:00Z')$$,
  '23505', null, 'cannot schedule twice from the same source job'
);

select results_eq(
  $$select recurring_type_name, recurring_type_color
      from public.get_cleaning_jobs(
        p_recurring_type_ids => array['40000000-0000-0000-0000-000000000002']::uuid[],
        p_page_size => 100
      )
     where id = current_setting('test.src_job_id')::uuid$$,
  $$values ('Weekly'::text, 'cyan'::text)$$,
  'get_cleaning_jobs filters by p_recurring_type_ids and returns recurring_type_name and color'
);

select is(
  (select count(*) from public.get_cleaning_jobs(
    p_recurring_type_ids => array['40000000-0000-0000-0000-000000000004']::uuid[],
    p_page_size => 100
  ) where id = current_setting('test.src_job_id')::uuid),
  0::bigint,
  'get_cleaning_jobs excludes jobs with a different recurring_type_id'
);

select lives_ok(
  $$select public.update_cleaning_job(current_setting('test.src_job_id')::uuid, jsonb_build_object(
      'schedule', '2026-01-10T09:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'est_hours', 3, 'rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001',
      'recurring_type_id', '40000000-0000-0000-0000-000000000003'
    ))$$,
  'update_cleaning_job updates recurring type'
);

select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  current_setting('test.next_job_id')::uuid,
  'update_cleaning_job preserves next_cleaning_job_id when updating recurring settings'
);

select is(
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  'update_cleaning_job preserves series_id when updating recurring settings'
);

select lives_ok(
  $$select public.update_cleaning_job(current_setting('test.next_job_id')::uuid, jsonb_build_object(
      'schedule', '2026-01-17T09:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'est_hours', 3, 'rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'
    ))$$,
  'update_cleaning_job clears recurring_cleaning_jobs when recurring_type_id is omitted'
);

select is(
  (select count(*) from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  0::bigint,
  'recurring_cleaning_jobs row is deleted when cleared'
);

select is(
  (select recurring_type_id from public.get_cleaning_jobs(p_page_size => 100)
    where id = current_setting('test.next_job_id')::uuid),
  null::uuid,
  'get_cleaning_jobs returns null recurring_type_id for one-time jobs'
);

reset role;
select * from finish();
rollback;
```

6. **Keep `CleaningJobListRow` in `src/types/db.ts` backwards-compatible until `T3C-F113`.**
   - Find (anchor line `  | 'messenger_link'`):
```ts
  | 'whatsapp'
  | 'messenger_link'
> & {
```
   - Replace with:
```ts
  | 'whatsapp'
  | 'messenger_link'
  | 'recurring_type_id'
  | 'recurring_type_name'
  | 'recurring_type_color'
> & {
```

7. **Update `docs/architecture/0025-Recurring-Cleaning-Jobs.md` status** from `accepted` to `in progress (T3C-B111 implemented)` (anchor line `- Status: accepted`).

**Gate (Full for B111):** `pnpm db:reset && pnpm test:db && pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** `src/types/database.types.ts` includes `schedule_next_cleaning_job`, `recurring_types`, `recurring_cleaning_jobs`, and the updated `get_cleaning_jobs` signature/return columns; `pnpm test:db` passes (`Result: PASS`), `lint`, `typecheck`, and `vitest` pass.

---

## Rollback

- Create a new migration dropping `public.schedule_next_cleaning_job(uuid, timestamptz)`, restoring `create_cleaning_job` (`0064`), `update_cleaning_job` (`0050`), and `get_cleaning_jobs` (`0080`), and dropping `public.recurring_cleaning_jobs` and `public.recurring_types` (plus their `app_permissions` rows); then run `pnpm db:types`.
- Revert `supabase/tests/database/color_motifs.test.sql` and `docs/architecture/0025-Recurring-Cleaning-Jobs.md`, and remove `supabase/tests/database/recurring_cleaning_jobs.test.sql` and `supabase/tests/database/recurring_job_rpcs.test.sql`.

## Conventional commits

Branch: `feat/T3C-B111-F112-F113-Recurring-Cleaning-Jobs` from `main`.

1. `feat(db): add recurring_types and recurring_cleaning_jobs tables` (`supabase/migrations/0091_recurring_cleaning_jobs.sql`, `src/types/database.types.ts`) — `Refs: T3C-B111`
2. `test(db): cover recurring_types and recurring_cleaning_jobs` (`supabase/tests/database/color_motifs.test.sql`, `supabase/tests/database/recurring_cleaning_jobs.test.sql`) — `Refs: T3C-B111`
3. `feat(db): add recurring job RPCs and get_cleaning_jobs columns` (`supabase/migrations/0092_recurring_job_rpcs.sql`, `src/types/database.types.ts`, `src/types/db.ts`) — `Refs: T3C-B111`
4. `test(db): cover recurring job RPCs` (`supabase/tests/database/recurring_job_rpcs.test.sql`) — `Refs: T3C-B111`
5. `docs(agents): mark recurring cleaning jobs backend implemented` (`docs/architecture/0025-Recurring-Cleaning-Jobs.md`) — `Refs: T3C-B111`

PR title: `feat(db): add recurring cleaning jobs tables and RPCs`
