# T3C-B94, T3C-F95, T3C-S96 Cleaner capacity hours (`cleaners_hours`, seed, list modal, and cleaner forms)

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted files in `git status --short` (`deno.lock`, `package.json`, `.claude/plans/T3C-B32-Logs-Table.md`, `.claude/plans/T3C-B56-Logs-Seed.md`, `e2e/demo/`, `playwright.demo.config.ts`) and never stage or overwrite them. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## User stories

- **T3C-B94** (Cleaners / Capacity Hours, Highest): As developer, I want a new table called `cleaners_hours` indicating how many hours should a single cleaner be attached (`cleaner_id`, `hours` int, `effective_period` `daterange`), and when it should be effective.
- **T3C-S96** (Cleaners / Capacity Hours, Highest; pre-req `T3C-B94`): Seed initial capacity hours for the local cleaner roster so operations sees allotted hours on the Cleaners screen.
- **T3C-F95** (Cleaners / Capacity Hours, High; pre-reqs `T3C-B94`, `T3C-S96`): As operations, I want to see the number of hours a cleaner should be allotted — a new `Hours` (button) column in the Cleaners screen that, when clicked, opens a modal asking the user if they want to change that cleaner's hours and when it should be effective — plus optional capacity hours inputs on `CleanerCreate`, `CleanerEdit`, and `CompanyCleanerCreate`.

## Why

Dispatchers need to know each cleaner's allotted capacity hours and schedule changes ahead of time (for example, changing from 40 hours to 32 hours starting next Monday, or setting a temporary reduced schedule for a specific date range) without losing historical capacity records. Modeling `effective_period` as a PostgreSQL `daterange` with a per-cleaner non-overlapping exclusion constraint guarantees at most one active capacity record for any cleaner on any date, while atomic RPCs (`set_cleaner_hours`, `create_and_assign_cleaners`, `update_cleaner_and_companies`, and `link_cleaner_companies`) trim or split overlapping periods cleanly so operations can manage capacity hours from the Cleaners list modal as well as on create, edit, and company-linking pages.

## Facts (verified 2026-12-21)

1. `main` is at commit `fcc72b0`. Latest migration is `supabase/migrations/0085_profiles_company_id.sql`; next free migration number is **`0086`**.
2. `supabase/migrations/0042_create_and_assign_cleaners.sql:8-35` defines `public.create_and_assign_cleaners(p_first_name text, p_last_name text, p_middle_name text default null, p_company_ids uuid[] default '{}')`. `supabase/migrations/0043_update_cleaner_and_companies.sql:11-47` defines `public.update_cleaner_and_companies(p_cleaner_id uuid, p_first_name text, p_last_name text, p_middle_name text default null, p_company_ids uuid[] default '{}')`. Both have pgTAP suites (`supabase/tests/database/create_and_assign_cleaners.test.sql`, `update_cleaner_and_companies.test.sql`) that call them with those positional arguments.
3. `supabase/config.jsonc:82-108` lists `db.seed.sql_paths`, ending at `"./seeds/24_invoice_template_styles.sql"` (no trailing comma; `.prettierrc.json` sets `"trailingComma": "none"` for `*.jsonc`).
4. `supabase/seeds/10_cleaners.sql:5-22` seeds 10 cleaners by `(first_name, last_name)`: `Aimee Calloway`, `Jen Ashdown`, `Joy Lindqvist`, `Leigha Fairweather`, `Lynn Orchard`, `Nilda Sorrento`, `Nosh Maddox`, `Ruth Penhallow`, `Samira Hollis`, and `Sheng Whitlock`. `supabase/seeds/11_company_cleaners.sql:6-22` links them by joining `public.cleaners` on `(first_name, last_name)`.
5. `supabase/tests/database/rbac.test.sql:61-69` fails if any `public` table lacks an `app_permissions` row for every role (`Admin`, `User`, `Super Admin`). `supabase/tests/database/rls.test.sql:23-30` fails if any `public` table does not have RLS enabled.
6. `src/app/providers/accessControlProvider.ts:11-24` lists dispatch tables in `ADMIN_WRITE_ONLY` (including `'cleaners'`, `'company_cleaners'`, `'preferred_cleaners'`). `src/app/providers/accessControlProvider.test.ts:35,45,55` tests those resources via `it.each(...)`.
7. `src/types/db.ts:35-39,87` defines `Cleaner`, `CompanyCleaner`, `CleanerCompanyLink`, and `CleanerWithCompanies`. `CleanerWithCompanies` is imported by `src/features/cleaners/utils/companyFilter.ts` and `src/features/cleaners/pages/CleanerList.tsx`.
8. `src/features/cleaners/pages/CleanerList.tsx:1-122` uses `useTable<CleanerWithCompanies, HttpError, SearchValues>` with `syncWithLocation: true`, `meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' }`, and renders three `<Table.Column>` items (`Name`, `Companies`, `Actions`).
9. `src/features/cleaners/pages/CleanerCreate.tsx:1-99`, `CleanerEdit.tsx:1-118`, and `CompanyCleanerCreate.tsx:1-87` are the three cleaner form pages, with tests `CleanerCreate.test.tsx`, `CleanerEdit.test.tsx`, and `CompanyCleanerCreate.test.tsx`. `CompanyCleanerCreate.tsx` currently uses `useCreateMany` on `company_cleaners`.
10. `src/shared/time-zone/usePreferredTimeZone.ts:6-31` exports `usePreferredTimeZone()` (returning `{ isLoaded, timeZone, isSaving, save }`) without importing `@/shared/supabase`.
11. `.prettierrc.json` uses `"semi": false`, `"singleQuote": true`, `"trailingComma": "all"`, `"printWidth": 100`. `eslint.config.js` enables `tseslint.configs.strictTypeChecked` and `stylisticTypeChecked`, forbids `../` imports, and forbids features importing other features or `@/app`.
12. `AGENTS.md:42-50` documents the seed files in `supabase/seeds/`.

## Decisions already made (do not reopen)

- **Table schema (`T3C-B94`):** `public.cleaners_hours` has `id uuid primary key default gen_random_uuid()`, `cleaner_id uuid not null references public.cleaners (id) on delete cascade`, `hours integer not null check (hours >= 0)`, and `effective_period daterange not null check (not isempty(effective_period))`, plus exclusion constraint `exclude using gist (cleaner_id extensions.gist_uuid_ops with =, effective_period with &&)` (via `btree_gist` in `extensions`) so one cleaner can never have two overlapping capacity periods.
- **Permissions:** Admin and Super Admin have `read, create, update, delete = true`; User has `read = true` and `false` for writes (`app_permissions` + 4 RLS policies calling `has_permission('cleaners_hours', ...)` + `'cleaners_hours'` in `ADMIN_WRITE_ONLY`).
- **Changing hours & splitting overlapping periods (`set_cleaner_hours` RPC):** `public.set_cleaner_hours(p_cleaner_id uuid, p_hours integer, p_effective_from date, p_effective_to date default null)` runs `security invoker`, checks `create`/`update`/`delete` permissions on `cleaners_hours`, locks the cleaner row `for update`, builds `[p_effective_from,)` when `p_effective_to` is null or `daterange(p_effective_from, p_effective_to, '[]')` (inclusive end date) when provided, trims or splits any overlapping existing `cleaners_hours` rows around the new range so prior history and future periods outside the new range are preserved, and inserts the new row.
- **Atomic cleaner form RPCs:**
  - Extend `create_and_assign_cleaners` and `update_cleaner_and_companies` (drop old 4-arg/5-arg signatures and recreate with trailing `p_hours integer default null, p_effective_from date default null, p_effective_to date default null`, preserving positional compatibility with existing pgTAP tests). When `p_hours is not null`, both call `set_cleaner_hours(...)` in the same transaction; when `p_hours is null` and `p_effective_from` or `p_effective_to` is non-null, they raise `22004`.
  - Add `link_cleaner_companies(p_cleaner_id uuid, p_company_ids uuid[], p_hours integer default null, p_effective_from date default null, p_effective_to date default null)` (`security invoker`, `on conflict (cleaner_id, company_id) do nothing`) so `CompanyCleanerCreate` links companies and optionally sets capacity hours in one transaction.
- **Seed (`T3C-S96`):** `supabase/seeds/25_cleaners_hours.sql` seeds an open-ended baseline period `[2026-01-01,)` for all 10 seeded cleaners in `10_cleaners.sql` (varied realistic hours: 24–40 hrs), guarded with `where not exists` so re-running the seed is idempotent.
- **UI (`T3C-F95`):**
  - Add an `Hours` column to `CleanerList.tsx` (between `Companies` and `Actions`) displaying a link `<Button>` with the cleaner's active allotted hours for today in the user's preferred time zone (e.g. `40 hrs`, `1 hr`, or `Set hours` when none is active; `Not set` when disabled for read-only Users).
  - Clicking the button opens `CleanerHoursModal`, which shows the cleaner's current capacity, any existing/scheduled capacity periods sorted chronologically (tagged `Current`, `Upcoming`, or `Past`), and a form asking whether to change the cleaner's hours (`Hours` integer >= 0, `Effective from` required date defaulting to today, and optional `Effective until` inclusive date leaving blank for ongoing).
  - Share `CleanerHoursPeriods` (recorded periods display) and `CapacityHoursFields` (`Hours`, `Effective from`, `Effective until`) across the modal and the cleaner forms:
    - `CleanerCreate`: optional `CapacityHoursFields` (`Hours` blank by default; when entered, `Effective from` defaults to today and `Effective until` is optional).
    - `CleanerEdit`: shows `CleanerHoursPeriods` for the loaded cleaner plus optional `CapacityHoursFields` (`Change capacity hours` blank by default so editing a name or company does not split existing capacity periods unless new hours are entered).
    - `CompanyCleanerCreate`: optional `CapacityHoursFields` (`Capacity hours` blank by default; when entered, saves atomically alongside the new company links via `link_cleaner_companies`).

### Open questions (do not block)

- **Hosted UAT / prod data:** `supabase/seeds/25_cleaners_hours.sql` runs locally on `db:reset`. On hosted environments, existing cleaners without rows show `Set hours` until operations sets their capacity from the Cleaners list or Edit page.
- **Future scheduling integration:** Capacity hours are stored as non-overlapping `daterange` intervals so future Dispatch/Schedule views can query `effective_period @> <job_date>` directly without schema changes.

## Out of scope

- Capacity utilization / assigned-vs-allotted hour rollups on the Cleaning Jobs or Dashboard screens.
- Deleting individual historical `cleaners_hours` rows from the UI (setting a new effective period automatically overrides/trims overlapping ranges).
- New Playwright e2e specs (keep the lean e2e suite small per `docs/architecture/0012-E2E-Test-Scope.md`; DB constraints/RPCs are covered by pgTAP and UI/API/date-range logic by Vitest).

## Steps

### Phase 1: `cleaners_hours` table, RLS, RPCs, and pgTAP tests (`T3C-B94`)

#### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B94-F95-S96-Cleaners-Capacity-Hours && ls -1 supabase/migrations | tail -n 3 && pnpm db:start
```

**Expect:**

- `git status --short` shows only pre-existing dirty files noted at the top (no unexpected changes in `src/` or `supabase/`).
- Branch switches to `feat/T3C-B94-F95-S96-Cleaners-Capacity-Hours`.
- Last migration listed is `0085_profiles_company_id.sql`.
- `pnpm db:start` succeeds (local Supabase stack running).

**Otherwise stop and report.**

#### Step 1. Create `supabase/migrations/0086_cleaners_hours.sql`

Create `supabase/migrations/0086_cleaners_hours.sql` with:

```sql
-- 0086_cleaners_hours: allotted capacity hours per cleaner over effective date ranges, plus atomic
-- RPCs to record or change capacity hours without overlapping periods (from the list modal as well
-- as CleanerCreate, CleanerEdit, and CompanyCleanerCreate).

-- btree_gist provides gist_uuid_ops for the per-cleaner non-overlapping daterange exclusion constraint.
create extension if not exists btree_gist with schema extensions;

create table public.cleaners_hours (
  id               uuid primary key default gen_random_uuid(),
  cleaner_id       uuid not null references public.cleaners (id) on delete cascade,
  hours            integer not null check (hours >= 0),
  effective_period daterange not null check (not isempty(effective_period)),
  constraint cleaners_hours_no_overlap
    exclude using gist (cleaner_id extensions.gist_uuid_ops with =, effective_period with &&)
);

create index cleaners_hours_cleaner_id_idx on public.cleaners_hours (cleaner_id);

-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.cleaners_hours enable row level security;

revoke all on public.cleaners_hours from anon, authenticated;
grant select, insert, update, delete on public.cleaners_hours to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy cleaners_hours_select
  on public.cleaners_hours for select to authenticated
  using ((select public.has_permission('cleaners_hours', 'read')));

create policy cleaners_hours_insert
  on public.cleaners_hours for insert to authenticated
  with check ((select public.has_permission('cleaners_hours', 'create')));

create policy cleaners_hours_update
  on public.cleaners_hours for update to authenticated
  using ((select public.has_permission('cleaners_hours', 'update')))
  with check ((select public.has_permission('cleaners_hours', 'update')));

create policy cleaners_hours_delete
  on public.cleaners_hours for delete to authenticated
  using ((select public.has_permission('cleaners_hours', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'cleaners_hours', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'cleaners_hours', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'cleaners_hours', true, true,  true,  true);

-- Atomically sets a cleaner's capacity hours for [p_effective_from, p_effective_to] (inclusive on
-- both ends; when p_effective_to is null, the period is ongoing: [p_effective_from,)).
-- Any existing rows for that cleaner that overlap the new period are trimmed or split around it so
-- history and future periods outside the new range remain intact without violating no-overlap.
create or replace function public.set_cleaner_hours(
  p_cleaner_id     uuid,
  p_hours          integer,
  p_effective_from date,
  p_effective_to   date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_period daterange;
  v_row    record;
  v_id     uuid;
begin
  if not public.has_permission('cleaners_hours', 'create')
     or not public.has_permission('cleaners_hours', 'update')
     or not public.has_permission('cleaners_hours', 'delete') then
    raise exception 'You do not have permission to change cleaner hours' using errcode = '42501';
  end if;

  if p_cleaner_id is null then
    raise exception 'A cleaner is required' using errcode = '22004';
  end if;

  if p_hours is null or p_hours < 0 then
    raise exception 'Hours must be zero or greater' using errcode = '22023';
  end if;

  if p_effective_from is null then
    raise exception 'An effective start date is required' using errcode = '22004';
  end if;

  if p_effective_to is not null and p_effective_to < p_effective_from then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  -- Lock the parent cleaner row to serialize concurrent capacity updates for the same cleaner.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  v_period := case
    when p_effective_to is null then daterange(p_effective_from, null, '[)')
    else daterange(p_effective_from, p_effective_to, '[]')
  end;

  for v_row in
    delete from public.cleaners_hours
     where cleaner_id = p_cleaner_id
       and effective_period && v_period
    returning hours, effective_period
  loop
    if lower_inf(v_row.effective_period)
       or lower(v_row.effective_period) < lower(v_period) then
      insert into public.cleaners_hours (cleaner_id, hours, effective_period)
      values (
        p_cleaner_id,
        v_row.hours,
        daterange(lower(v_row.effective_period), lower(v_period), '[)')
      );
    end if;

    if not upper_inf(v_period)
       and (upper_inf(v_row.effective_period)
            or upper(v_row.effective_period) > upper(v_period)) then
      insert into public.cleaners_hours (cleaner_id, hours, effective_period)
      values (
        p_cleaner_id,
        v_row.hours,
        daterange(upper(v_period), upper(v_row.effective_period), '[)')
      );
    end if;
  end loop;

  insert into public.cleaners_hours (cleaner_id, hours, effective_period)
  values (p_cleaner_id, p_hours, v_period)
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.set_cleaner_hours(uuid, integer, date, date) from public, anon;
grant  execute on function public.set_cleaner_hours(uuid, integer, date, date) to authenticated;

-- Extend create_and_assign_cleaners with optional initial capacity hours.
drop function if exists public.create_and_assign_cleaners(text, text, text, uuid[]);

create function public.create_and_assign_cleaners(
  p_first_name     text,
  p_last_name      text,
  p_middle_name    text default null,
  p_company_ids    uuid[] default '{}',
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cleaner_id uuid;
begin
  insert into public.cleaners (first_name, middle_name, last_name)
  values (p_first_name, p_middle_name, p_last_name)
  returning id into v_cleaner_id;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct v_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      v_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  end if;

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date) to authenticated;

-- Extend update_cleaner_and_companies with optional capacity hours update.
drop function if exists public.update_cleaner_and_companies(uuid, text, text, text, uuid[]);

create function public.update_cleaner_and_companies(
  p_cleaner_id     uuid,
  p_first_name     text,
  p_last_name      text,
  p_middle_name    text default null,
  p_company_ids    uuid[] default '{}',
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.cleaners
     set first_name  = p_first_name,
         middle_name = p_middle_name,
         last_name   = p_last_name
   where id = p_cleaner_id;

  if not found then
    raise exception 'Cleaner % not found or not allowed to change', p_cleaner_id
      using errcode = '42501';
  end if;

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
  from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  on conflict (cleaner_id, company_id) do nothing;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      p_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  end if;
end;
$$;

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date) to authenticated;

-- Atomically link a cleaner to one or more companies and optionally set capacity hours.
create or replace function public.link_cleaner_companies(
  p_cleaner_id     uuid,
  p_company_ids    uuid[],
  p_hours          integer default null,
  p_effective_from date default null,
  p_effective_to   date default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_cleaner_id is null
     or p_company_ids is null
     or cardinality(p_company_ids) = 0
     or exists (select 1 from unnest(p_company_ids) as c where c is null) then
    raise exception 'A cleaner and at least one company are required' using errcode = '22004';
  end if;

  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  insert into public.company_cleaners (cleaner_id, company_id)
  select distinct p_cleaner_id, company_id
    from unnest(p_company_ids) as company_id
  on conflict (cleaner_id, company_id) do nothing;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      p_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  end if;
end;
$$;

revoke execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date) from public, anon;
grant  execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date) to authenticated;
```

**Gate:** `pnpm exec supabase db reset --yes && pnpm db:types`
**Expect:** Migration `0086_cleaners_hours.sql` applies with zero errors and `src/types/database.types.ts` includes `cleaners_hours`, `set_cleaner_hours`, `link_cleaner_companies`, and the updated `create_and_assign_cleaners` / `update_cleaner_and_companies` signatures.

#### Step 2. Create `supabase/tests/database/cleaners_hours.test.sql`

Create `supabase/tests/database/cleaners_hours.test.sql` with:

```sql
-- pgTAP: cleaners_hours. RLS, permissions, constraints, set_cleaner_hours, and form RPCs.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice User and Carol Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture company and cleaners, inserted as table owner.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Hours Test Co');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Hours', 'CleanerOne'),
  ('c2000000-0000-0000-0000-000000000002', 'Hours', 'CleanerTwo');

-- 1: RLS is enabled.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaners_hours'::regclass),
  'cleaners_hours has RLS enabled'
);

-- 2-4: anon is denied table and RPC access.
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaners_hours$$,
  '42501',
  null,
  'anon is denied select on cleaners_hours'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000001', 40, '2026-01-01', null)$$,
  '42501',
  null,
  'anon cannot call set_cleaner_hours'
);
select throws_ok(
  $$select public.link_cleaner_companies('c2000000-0000-0000-0000-000000000001', array['c0000000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501',
  null,
  'anon cannot call link_cleaner_companies'
);
reset role;

-- 5-6: Admin can write directly and via set_cleaner_hours.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 40, '[2026-01-01,2026-06-01)')$$,
  'an Admin can insert into cleaners_hours'
);
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 30, '2026-01-01', null)$$,
  'an Admin can call set_cleaner_hours'
);
reset role;

-- 7-13: User can read, cannot write directly or via RPCs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000001') = 1,
  'a User can read cleaners_hours'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, '[2026-06-01,)')$$,
  '42501',
  null,
  'a User cannot insert into cleaners_hours'
);
select lives_ok(
  $$update public.cleaners_hours set hours = 99$$,
  'a User update is silently filtered by RLS'
);
select lives_ok(
  $$delete from public.cleaners_hours$$,
  'a User delete is silently filtered by RLS'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000001', 25, '2026-06-01', null)$$,
  '42501',
  null,
  'a User cannot call set_cleaner_hours'
);
select throws_ok(
  $$select public.link_cleaner_companies('c2000000-0000-0000-0000-000000000001', array['c0000000-0000-0000-0000-000000000001']::uuid[], 25, '2026-06-01', null)$$,
  '42501',
  null,
  'a User cannot call link_cleaner_companies'
);
reset role;

select is(
  (select hours from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000001'),
  40,
  'CleanerOne hours survive the User update and delete attempts'
);

-- 14-19: Table constraints (as owner).
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values (null, 40, '[2026-06-01,)')$$,
  '23502',
  null,
  'cleaner_id is required'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('99999999-9999-9999-9999-999999999999', 40, '[2026-06-01,)')$$,
  '23503',
  null,
  'cleaner_id must exist in cleaners'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', -1, '[2026-06-01,)')$$,
  '23514',
  null,
  'hours cannot be negative'
);
select lives_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 0, '[2026-06-01,2026-07-01)')$$,
  'zero hours is allowed and adjacent ranges do not overlap'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, 'empty')$$,
  '23514',
  null,
  'empty effective_period is rejected'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, '[2026-05-15,2026-06-15)')$$,
  '23P01',
  null,
  'overlapping effective_period for the same cleaner is rejected'
);

-- 20-26: set_cleaner_hours splits/trims overlapping ranges and validates inputs (as Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- CleanerTwo currently has [2026-01-01,) at 30 hrs. Set a temporary bounded override [2026-03-01, 2026-03-15] at 15 hrs.
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 15, '2026-03-01', '2026-03-15')$$,
  'set_cleaner_hours splits an open-ended period around a bounded override'
);
select set_eq(
  $$select hours || ':' || effective_period::text
      from public.cleaners_hours
     where cleaner_id = 'c2000000-0000-0000-0000-000000000002'$$,
  $$values
    ('30:[2026-01-01,2026-03-01)'),
    ('15:[2026-03-01,2026-03-16)'),
    ('30:[2026-03-16,)')$$,
  'bounded override splits existing row into before, override, and after periods'
);

-- Now set an ongoing change starting 2026-03-10 at 25 hrs; covers part of override and all of after.
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 25, '2026-03-10', null)$$,
  'set_cleaner_hours trims and replaces multiple overlapping periods'
);
select set_eq(
  $$select hours || ':' || effective_period::text
      from public.cleaners_hours
     where cleaner_id = 'c2000000-0000-0000-0000-000000000002'$$,
  $$values
    ('30:[2026-01-01,2026-03-01)'),
    ('15:[2026-03-01,2026-03-10)'),
    ('25:[2026-03-10,)')$$,
  'ongoing change trims the overlapping override and removes later covered periods'
);

select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', -5, '2026-04-01', null)$$,
  '22023',
  null,
  'set_cleaner_hours rejects negative hours'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 20, '2026-04-10', '2026-04-01')$$,
  '22023',
  null,
  'set_cleaner_hours rejects end date before start date'
);
select throws_ok(
  $$select public.set_cleaner_hours('99999999-9999-9999-9999-999999999999', 20, '2026-04-01', null)$$,
  '23503',
  null,
  'set_cleaner_hours rejects an unknown cleaner'
);

-- 27-35: create_and_assign_cleaners, update_cleaner_and_companies, and link_cleaner_companies with hours.
select lives_ok(
  $$select public.create_and_assign_cleaners(
      'Rhea', 'HoursCreate', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      36, '2026-02-01', null)$$,
  'create_and_assign_cleaners creates cleaner, company link, and initial hours'
);
select is(
  (select ch.hours || ':' || ch.effective_period::text
     from public.cleaners_hours ch
     join public.cleaners c on c.id = ch.cleaner_id
    where c.last_name = 'HoursCreate'),
  '36:[2026-02-01,)',
  'created cleaner has the initial capacity hours row'
);
select throws_ok(
  $$select public.create_and_assign_cleaners(
      'Rollback', 'HoursFail', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      -1, '2026-02-01', null)$$,
  '22023',
  null,
  'invalid hours rolls back create_and_assign_cleaners'
);
select is(
  (select count(*) from public.cleaners where last_name = 'HoursFail'),
  0::bigint,
  'failed create_and_assign_cleaners saves no cleaner'
);
select lives_ok(
  $$select public.update_cleaner_and_companies(
      (select id from public.cleaners where last_name = 'HoursCreate'),
      'Rhea', 'HoursCreate', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      28, '2026-05-01', null)$$,
  'update_cleaner_and_companies updates capacity hours in the same call'
);
select set_eq(
  $$select ch.hours || ':' || ch.effective_period::text
      from public.cleaners_hours ch
      join public.cleaners c on c.id = ch.cleaner_id
     where c.last_name = 'HoursCreate'$$,
  $$values ('36:[2026-02-01,2026-05-01)'), ('28:[2026-05-01,)')$$,
  'update_cleaner_and_companies trims the prior period when new hours are given'
);
select lives_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000001',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      38, '2026-08-01', null)$$,
  'link_cleaner_companies links company and sets capacity hours atomically'
);
select is(
  (select count(*) from public.company_cleaners
    where cleaner_id = 'c2000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  1::bigint,
  'link_cleaner_companies created the company link'
);
select throws_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000001',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      null, '2026-08-01', null)$$,
  '22004',
  null,
  'link_cleaner_companies rejects an effective date when hours are omitted'
);
reset role;

-- 36: Deleting a cleaner cascades to cleaners_hours.
delete from public.cleaners where id = 'c2000000-0000-0000-0000-000000000002';
select is(
  (select count(*) from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000002'),
  0::bigint,
  'deleting a cleaner cascades to cleaners_hours'
);

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** All pgTAP suites pass, including `cleaners_hours.test.sql` (`36/36`), `create_and_assign_cleaners.test.sql`, `update_cleaner_and_companies.test.sql`, `rbac.test.sql`, and `rls.test.sql`.

---

### Phase 2: Seed capacity hours for seeded cleaners (`T3C-S96`)

#### Step 3. Create `supabase/seeds/25_cleaners_hours.sql` and register it

Create `supabase/seeds/25_cleaners_hours.sql` with:

```sql
-- Local development seed: allotted capacity hours per cleaner. NEVER run against a hosted project.
-- Needs 10_cleaners.sql. Safe to run more than once.

insert into public.cleaners_hours (cleaner_id, hours, effective_period)
select c.id, v.hours, daterange('2026-01-01', null, '[)')
from (values
  ('Aimee',  'Calloway',    40),
  ('Jen',    'Ashdown',     40),
  ('Joy',    'Lindqvist',   32),
  ('Leigha', 'Fairweather', 40),
  ('Lynn',   'Orchard',     24),
  ('Nilda',  'Sorrento',    40),
  ('Nosh',   'Maddox',      32),
  ('Ruth',   'Penhallow',   40),
  ('Samira', 'Hollis',      30),
  ('Sheng',  'Whitlock',    40)
) as v(first_name, last_name, hours)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
where not exists (
  select 1 from public.cleaners_hours ch where ch.cleaner_id = c.id
);
```

Edit `supabase/config.jsonc` (`sql_paths` at lines 105-106):

- Find:
```jsonc
        "./seeds/23_invoices.sql",
        "./seeds/24_invoice_template_styles.sql"
      ]
```
- Replace with:
```jsonc
        "./seeds/23_invoices.sql",
        "./seeds/24_invoice_template_styles.sql",
        "./seeds/25_cleaners_hours.sql"
      ]
```

Edit `AGENTS.md` (lines 47-50):

- Find:
```
                               23_invoices, 24_invoice_template_styles (The Tidy Team's four invoice styles, copied from
                               invoice_templates/tidy-team-<variant>.html), plus invoice_assets/ (seeded into Storage bucket
```
- Replace with:
```
                               23_invoices, 24_invoice_template_styles (The Tidy Team's four invoice styles, copied from
                               invoice_templates/tidy-team-<variant>.html), 25_cleaners_hours, plus invoice_assets/ (seeded into Storage bucket
```

**Gate:** `pnpm exec supabase db reset --yes && pnpm db:types`
**Expect:** Reset succeeds with `25_cleaners_hours.sql` loaded and no constraint errors.

#### Step 4. Create `supabase/tests/database/cleaners_hours_seed.test.sql`

Create `supabase/tests/database/cleaners_hours_seed.test.sql` with:

```sql
-- pgTAP: seeded cleaners each have an active capacity hours row and the seed is idempotent.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select count(*)
     from public.cleaners c
    where not exists (
      select 1 from public.cleaners_hours ch
       where ch.cleaner_id = c.id
         and ch.effective_period @> '2026-12-21'::date
    )),
  0::bigint,
  'every seeded cleaner has an active cleaners_hours row'
);

select is(
  (select count(*) from public.cleaners_hours),
  10::bigint,
  'seed creates 10 cleaners_hours rows'
);

-- Re-running the seed insert adds no duplicate rows and raises no overlap error.
insert into public.cleaners_hours (cleaner_id, hours, effective_period)
select c.id, v.hours, daterange('2026-01-01', null, '[)')
from (values
  ('Aimee',  'Calloway',    40),
  ('Jen',    'Ashdown',     40),
  ('Joy',    'Lindqvist',   32),
  ('Leigha', 'Fairweather', 40),
  ('Lynn',   'Orchard',     24),
  ('Nilda',  'Sorrento',    40),
  ('Nosh',   'Maddox',      32),
  ('Ruth',   'Penhallow',   40),
  ('Samira', 'Hollis',      30),
  ('Sheng',  'Whitlock',    40)
) as v(first_name, last_name, hours)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
where not exists (
  select 1 from public.cleaners_hours ch where ch.cleaner_id = c.id
);

select is(
  (select count(*) from public.cleaners_hours),
  10::bigint,
  'seeding cleaners_hours twice creates no extra rows'
);

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** All pgTAP suites pass, including `cleaners_hours_seed.test.sql` (`3/3`).

---

### Phase 3: Cleaners UI — `Hours` column, modal, cleaner forms, API, helpers, and tests (`T3C-F95`)

#### Step 5. Update `accessControlProvider` and `src/types/db.ts`

Edit `src/app/providers/accessControlProvider.ts` (lines 14-16):

- Find:
```ts
  'cleaners',
  'company_cleaners',
  'preferred_cleaners',
```
- Replace with:
```ts
  'cleaners',
  'cleaners_hours',
  'company_cleaners',
  'preferred_cleaners',
```

Edit `src/app/providers/accessControlProvider.test.ts` (lines 35-65):

- Find:
```ts
  it.each(['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs', 'invoices'])(
    'lets a User read %s without asking who they are',
    async (resource) => {
      getIdentity.mockClear()
      const res = await accessControlProvider.can({ resource, action: 'list' })
      expect(res).toEqual({ can: true })
      expect(getIdentity).not.toHaveBeenCalled()
    },
  )

  it.each(['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs', 'invoices'])(
    'lets an Admin change %s',
    async (resource) => {
      getIdentity.mockResolvedValue({ id: 'u3', roleId: ADMIN_ROLE_ID })
      for (const action of ['create', 'edit', 'delete']) {
        expect(await accessControlProvider.can({ resource, action })).toEqual({ can: true })
      }
    },
  )

  it.each(['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs', 'invoices'])(
    'denies a User changing %s',
```
- Replace with:
```ts
  it.each([
    'clients',
    'contacts',
    'cleaners',
    'cleaners_hours',
    'company_cleaners',
    'cleaning_jobs',
    'invoices',
  ])('lets a User read %s without asking who they are', async (resource) => {
    getIdentity.mockClear()
    const res = await accessControlProvider.can({ resource, action: 'list' })
    expect(res).toEqual({ can: true })
    expect(getIdentity).not.toHaveBeenCalled()
  })

  it.each([
    'clients',
    'contacts',
    'cleaners',
    'cleaners_hours',
    'company_cleaners',
    'cleaning_jobs',
    'invoices',
  ])('lets an Admin change %s', async (resource) => {
    getIdentity.mockResolvedValue({ id: 'u3', roleId: ADMIN_ROLE_ID })
    for (const action of ['create', 'edit', 'delete']) {
      expect(await accessControlProvider.can({ resource, action })).toEqual({ can: true })
    }
  })

  it.each([
    'clients',
    'contacts',
    'cleaners',
    'cleaners_hours',
    'company_cleaners',
    'cleaning_jobs',
    'invoices',
  ])(
    'denies a User changing %s',
```

Edit `src/types/db.ts` (lines 34-39 and 87):

- Find:
```ts
export type Cleaner = Tables<'cleaners'>
export type CompanyCleaner = Tables<'company_cleaners'>
```
- Replace with:
```ts
export type Cleaner = Tables<'cleaners'>
export type CleanerHours = Tables<'cleaners_hours'>
export type CleanerHoursSummary = Pick<CleanerHours, 'id' | 'hours' | 'effective_period'>
export type CompanyCleaner = Tables<'company_cleaners'>
```

- Find:
```ts
export type CleanerWithCompanies = Cleaner & { company_cleaners: CleanerCompanyLink[] }
```
- Replace with:
```ts
export type CleanerWithCompanies = Cleaner & { company_cleaners: CleanerCompanyLink[] }
export type CleanerListRow = CleanerWithCompanies & {
  cleaners_hours: CleanerHoursSummary[]
}
```

**Gate:** `pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/app/providers/accessControlProvider.test.ts`
**Expect:** Typecheck passes and `accessControlProvider.test.ts` passes all cases.

#### Step 6. Update cleaner API helpers and create `cleanerHours` utils with tests

Edit `src/features/cleaners/api/types.ts` (lines 1-10):

- Find:
```ts
export interface NewCleanerInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}
```
- Replace with:
```ts
export interface CapacityHoursInput {
  hours?: number | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
}

export interface NewCleanerInput extends CapacityHoursInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}

export interface LinkCleanerCompaniesInput extends CapacityHoursInput {
  cleanerId: string
  companyIds: string[]
}
```

Edit `src/features/cleaners/api/createCleanerWithCompanies.ts` (lines 1-22):

- Find:
```ts
  const { data, error } = await client.rpc('create_and_assign_cleaners', {
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
  })
```
- Replace with:
```ts
  const { data, error } = await client.rpc('create_and_assign_cleaners', {
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
    p_hours: input.hours ?? undefined,
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
```

Edit `src/features/cleaners/api/updateCleanerWithCompanies.ts` (lines 1-22):

- Find:
```ts
  const { error } = await client.rpc('update_cleaner_and_companies', {
    p_cleaner_id: input.id,
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
  })
```
- Replace with:
```ts
  const { error } = await client.rpc('update_cleaner_and_companies', {
    p_cleaner_id: input.id,
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
    p_hours: input.hours ?? undefined,
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
```

Create `src/features/cleaners/api/createCleanerWithCompanies.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('createCleanerWithCompanies', () => {
  it('calls create_and_assign_cleaners with optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'k1', error: null }) }
    const id = await createCleanerWithCompanies(client as unknown as AppSupabaseClient, {
      first_name: 'Tina',
      middle_name: null,
      last_name: 'Moran',
      company_ids: ['co1'],
      hours: 32,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(id).toBe('k1')
    expect(client.rpc).toHaveBeenCalledWith('create_and_assign_cleaners', {
      p_first_name: 'Tina',
      p_last_name: 'Moran',
      p_middle_name: undefined,
      p_company_ids: ['co1'],
      p_hours: 32,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'rls denied' } }),
    }
    await expect(
      createCleanerWithCompanies(client as unknown as AppSupabaseClient, {
        first_name: 'Tina',
        last_name: 'Moran',
        company_ids: [],
      }),
    ).rejects.toThrow('rls denied')
  })
})
```

Create `src/features/cleaners/api/updateCleanerWithCompanies.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateCleanerWithCompanies', () => {
  it('calls update_cleaner_and_companies with optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await updateCleanerWithCompanies(client as unknown as AppSupabaseClient, {
      id: 'k1',
      first_name: 'Ada',
      middle_name: null,
      last_name: 'Lovelace',
      company_ids: ['co1'],
      hours: 24,
      effectiveFrom: '2027-01-01',
      effectiveTo: '2027-01-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('update_cleaner_and_companies', {
      p_cleaner_id: 'k1',
      p_first_name: 'Ada',
      p_last_name: 'Lovelace',
      p_middle_name: undefined,
      p_company_ids: ['co1'],
      p_hours: 24,
      p_effective_from: '2027-01-01',
      p_effective_to: '2027-01-31',
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'not allowed' } }),
    }
    await expect(
      updateCleanerWithCompanies(client as unknown as AppSupabaseClient, {
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: [],
      }),
    ).rejects.toThrow('not allowed')
  })
})
```

Create `src/features/cleaners/api/setCleanerHours.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface SetCleanerHoursInput {
  cleanerId: string
  hours: number
  effectiveFrom: string
  effectiveTo: string | null
}

/**
 * Calls set_cleaner_hours (0086): sets a cleaner's allotted hours for [effectiveFrom, effectiveTo]
 * (or ongoing when effectiveTo is null), trimming or splitting overlapping periods in one
 * transaction. Throws the database error message when refused.
 */
export async function setCleanerHours(
  client: AppSupabaseClient,
  input: SetCleanerHoursInput,
): Promise<string> {
  const { data, error } = await client.rpc('set_cleaner_hours', {
    p_cleaner_id: input.cleanerId,
    p_hours: input.hours,
    p_effective_from: input.effectiveFrom,
    p_effective_to: input.effectiveTo ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}
```

Create `src/features/cleaners/api/setCleanerHours.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { setCleanerHours } from '@/features/cleaners/api/setCleanerHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('setCleanerHours', () => {
  it('calls set_cleaner_hours with ongoing end date omitted', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'h1', error: null }) }
    const id = await setCleanerHours(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      hours: 32,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(id).toBe('h1')
    expect(client.rpc).toHaveBeenCalledWith('set_cleaner_hours', {
      p_cleaner_id: 'k1',
      p_hours: 32,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
    })
  })

  it('passes p_effective_to when an end date is provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'h2', error: null }) }
    await setCleanerHours(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      hours: 20,
      effectiveFrom: '2027-01-01',
      effectiveTo: '2027-01-15',
    })
    expect(client.rpc).toHaveBeenCalledWith('set_cleaner_hours', {
      p_cleaner_id: 'k1',
      p_hours: 20,
      p_effective_from: '2027-01-01',
      p_effective_to: '2027-01-15',
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'You do not have permission to change cleaner hours' },
      }),
    }
    await expect(
      setCleanerHours(client as unknown as AppSupabaseClient, {
        cleanerId: 'k1',
        hours: 40,
        effectiveFrom: '2026-12-21',
        effectiveTo: null,
      }),
    ).rejects.toThrow('You do not have permission to change cleaner hours')
  })
})
```

Create `src/features/cleaners/api/linkCleanerCompanies.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { LinkCleanerCompaniesInput } from '@/features/cleaners/api/types'

/**
 * Calls link_cleaner_companies (0086): links a cleaner to the chosen companies and optionally
 * updates capacity hours in one database transaction.
 */
export async function linkCleanerCompanies(
  client: AppSupabaseClient,
  input: LinkCleanerCompaniesInput,
): Promise<void> {
  const { error } = await client.rpc('link_cleaner_companies', {
    p_cleaner_id: input.cleanerId,
    p_company_ids: input.companyIds,
    p_hours: input.hours ?? undefined,
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
  if (error) throw new Error(error.message)
}
```

Create `src/features/cleaners/api/linkCleanerCompanies.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('linkCleanerCompanies', () => {
  it('calls link_cleaner_companies with company ids and optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await linkCleanerCompanies(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      companyIds: ['co1', 'co2'],
      hours: 30,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(client.rpc).toHaveBeenCalledWith('link_cleaner_companies', {
      p_cleaner_id: 'k1',
      p_company_ids: ['co1', 'co2'],
      p_hours: 30,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'not permitted' } }),
    }
    await expect(
      linkCleanerCompanies(client as unknown as AppSupabaseClient, {
        cleanerId: 'k1',
        companyIds: ['co1'],
      }),
    ).rejects.toThrow('not permitted')
  })
})
```

Create `src/features/cleaners/utils/cleanerHours.ts`:

```ts
import type { Dayjs } from 'dayjs'
import type { CleanerHoursSummary } from '@/types/db'

export interface ParsedDateRange {
  startInclusive: string | null
  endInclusive: string | null
}

export interface CapacityHoursFormValues {
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface CapacityHoursPayload {
  hours: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
}

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(year, month - 1, day + days))
  return dt.toISOString().slice(0, 10)
}

function formatIsoDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Today's YYYY-MM-DD wall-clock date in the given IANA time zone. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Parses a PostgreSQL daterange string (e.g. "[2026-01-01,)") into inclusive ISO bounds. */
export function parseDateRange(period: string): ParsedDateRange | null {
  if (!period || period === 'empty') return null
  const match = /^([[(])([^,]*),([^)\]]*)([)\]])$/.exec(period.trim())
  if (!match) return null
  const [, openBracket, rawStart, rawEnd, closeBracket] = match
  const trimmedStart = rawStart.trim()
  const trimmedEnd = rawEnd.trim()
  const startInclusive = trimmedStart
    ? openBracket === '['
      ? trimmedStart
      : addDaysIso(trimmedStart, 1)
    : null
  const endInclusive = trimmedEnd
    ? closeBracket === ']'
      ? trimmedEnd
      : addDaysIso(trimmedEnd, -1)
    : null
  if (startInclusive !== null && endInclusive !== null && startInclusive > endInclusive) {
    return null
  }
  return { startInclusive, endInclusive }
}

/** True when `isoDate` (YYYY-MM-DD) falls inside the PostgreSQL daterange `period`. */
export function isDateInRange(isoDate: string, period: string): boolean {
  const parsed = parseDateRange(period)
  if (!parsed) return false
  if (parsed.startInclusive !== null && isoDate < parsed.startInclusive) return false
  if (parsed.endInclusive !== null && isoDate > parsed.endInclusive) return false
  return true
}

/** Finds the capacity hours entry active on `todayIso`, or null if none covers that date. */
export function findCurrentHours(
  entries: readonly CleanerHoursSummary[],
  todayIso: string,
): CleanerHoursSummary | null {
  return entries.find((entry) => isDateInRange(todayIso, entry.effective_period)) ?? null
}

/** Sorts capacity hours entries chronologically by effective start date (unbounded start first). */
export function sortCleanerHours(
  entries: readonly CleanerHoursSummary[],
): CleanerHoursSummary[] {
  return [...entries].sort((a, b) => {
    const startA = parseDateRange(a.effective_period)?.startInclusive ?? ''
    const startB = parseDateRange(b.effective_period)?.startInclusive ?? ''
    return startA.localeCompare(startB)
  })
}

export type PeriodStatus = 'current' | 'upcoming' | 'past'

/** Classifies a daterange relative to `todayIso`. */
export function periodStatus(period: string, todayIso: string): PeriodStatus | null {
  const parsed = parseDateRange(period)
  if (!parsed) return null
  if (isDateInRange(todayIso, period)) return 'current'
  if (parsed.startInclusive !== null && parsed.startInclusive > todayIso) return 'upcoming'
  return 'past'
}

/** Human-readable label for a PostgreSQL daterange effective period. */
export function formatEffectivePeriod(period: string): string {
  const parsed = parseDateRange(period)
  if (!parsed) return 'Invalid period'
  const { startInclusive, endInclusive } = parsed
  if (startInclusive !== null && endInclusive !== null) {
    if (startInclusive === endInclusive) return formatIsoDate(startInclusive)
    return `${formatIsoDate(startInclusive)} – ${formatIsoDate(endInclusive)}`
  }
  if (startInclusive !== null) return `From ${formatIsoDate(startInclusive)} (ongoing)`
  if (endInclusive !== null) return `Until ${formatIsoDate(endInclusive)}`
  return 'Always'
}

/** Formats an integer hours count with unit ("1 hr", "40 hrs"). */
export function formatHoursLabel(hours: number): string {
  return `${String(hours)} ${hours === 1 ? 'hr' : 'hrs'}`
}

/** Extracts RPC-ready capacity fields; returns nulls when hours are left blank. */
export function toCapacityHoursPayload(values: CapacityHoursFormValues): CapacityHoursPayload {
  if (values.hours === null || values.hours === undefined) {
    return { hours: null, effectiveFrom: null, effectiveTo: null }
  }
  return {
    hours: values.hours,
    effectiveFrom: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
    effectiveTo: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
  }
}
```

Create `src/features/cleaners/utils/cleanerHours.test.ts`:

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  findCurrentHours,
  formatEffectivePeriod,
  formatHoursLabel,
  isDateInRange,
  parseDateRange,
  periodStatus,
  sortCleanerHours,
  toCapacityHoursPayload,
  todayInTimeZone,
} from '@/features/cleaners/utils/cleanerHours'
import type { CleanerHoursSummary } from '@/types/db'

describe('todayInTimeZone', () => {
  it('formats the calendar date in the given IANA zone', () => {
    // 2026-12-22 02:00 UTC is still 2026-12-21 19:00 in America/Edmonton (UTC-7).
    const instant = new Date('2026-12-22T02:00:00Z')
    expect(todayInTimeZone('America/Edmonton', instant)).toBe('2026-12-21')
    expect(todayInTimeZone('UTC', instant)).toBe('2026-12-22')
  })
})

describe('parseDateRange and isDateInRange', () => {
  it('parses an ongoing range [YYYY-MM-DD,)', () => {
    expect(parseDateRange('[2026-01-01,)')).toEqual({
      startInclusive: '2026-01-01',
      endInclusive: null,
    })
    expect(isDateInRange('2025-12-31', '[2026-01-01,)')).toBe(false)
    expect(isDateInRange('2026-01-01', '[2026-01-01,)')).toBe(true)
    expect(isDateInRange('2030-05-01', '[2026-01-01,)')).toBe(true)
  })

  it('parses a bounded canonical range [start,end) with exclusive upper bound', () => {
    expect(parseDateRange('[2026-03-01,2026-03-16)')).toEqual({
      startInclusive: '2026-03-01',
      endInclusive: '2026-03-15',
    })
    expect(isDateInRange('2026-03-15', '[2026-03-01,2026-03-16)')).toBe(true)
    expect(isDateInRange('2026-03-16', '[2026-03-01,2026-03-16)')).toBe(false)
  })

  it('returns null for empty or invalid ranges', () => {
    expect(parseDateRange('empty')).toBeNull()
    expect(parseDateRange('')).toBeNull()
    expect(isDateInRange('2026-03-01', 'empty')).toBe(false)
  })
})

describe('findCurrentHours, sortCleanerHours, periodStatus', () => {
  const entries: CleanerHoursSummary[] = [
    { id: 'h3', hours: 25, effective_period: '[2027-01-01,)' },
    { id: 'h1', hours: 40, effective_period: '[2026-01-01,2026-12-01)' },
    { id: 'h2', hours: 32, effective_period: '[2026-12-01,2027-01-01)' },
  ]

  it('finds the entry covering today', () => {
    expect(findCurrentHours(entries, '2026-12-21')?.id).toBe('h2')
    expect(findCurrentHours(entries, '2025-12-31')).toBeNull()
  })

  it('sorts chronologically by start date', () => {
    expect(sortCleanerHours(entries).map((e) => e.id)).toEqual(['h1', 'h2', 'h3'])
  })

  it('classifies past, current, and upcoming periods', () => {
    expect(periodStatus('[2026-01-01,2026-12-01)', '2026-12-21')).toBe('past')
    expect(periodStatus('[2026-12-01,2027-01-01)', '2026-12-21')).toBe('current')
    expect(periodStatus('[2027-01-01,)', '2026-12-21')).toBe('upcoming')
  })
})

describe('formatting and payload helpers', () => {
  it('formats periods clearly', () => {
    expect(formatEffectivePeriod('[2026-01-01,)')).toBe('From Jan 1, 2026 (ongoing)')
    expect(formatEffectivePeriod('[2026-03-01,2026-03-16)')).toBe('Mar 1, 2026 – Mar 15, 2026')
    expect(formatEffectivePeriod('[2026-03-01,2026-03-02)')).toBe('Mar 1, 2026')
    expect(formatEffectivePeriod('(,2026-06-01)')).toBe('Until May 31, 2026')
  })

  it('formats hours with singular or plural unit', () => {
    expect(formatHoursLabel(1)).toBe('1 hr')
    expect(formatHoursLabel(40)).toBe('40 hrs')
    expect(formatHoursLabel(0)).toBe('0 hrs')
  })

  it('returns null fields when hours are omitted and ISO dates when provided', () => {
    expect(
      toCapacityHoursPayload({
        hours: null,
        effective_from: dayjs('2026-12-21'),
        effective_to: null,
      }),
    ).toEqual({ hours: null, effectiveFrom: null, effectiveTo: null })

    expect(
      toCapacityHoursPayload({
        hours: 32,
        effective_from: dayjs('2026-12-21'),
        effective_to: dayjs('2026-12-31'),
      }),
    ).toEqual({ hours: 32, effectiveFrom: '2026-12-21', effectiveTo: '2026-12-31' })
  })
})
```

**Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaners/api/ src/features/cleaners/utils/`
**Expect:** Lint, typecheck, and all API and utils tests pass.

#### Step 7. Create `CleanerHoursPeriods`, `CapacityHoursFields`, and `CleanerHoursModal` with tests

Create `src/features/cleaners/components/CleanerHoursPeriods.tsx`:

```tsx
import { Flex, Tag, Typography } from 'antd'
import {
  formatEffectivePeriod,
  formatHoursLabel,
  periodStatus,
  sortCleanerHours,
} from '@/features/cleaners/utils/cleanerHours'
import type { CleanerHoursSummary } from '@/types/db'

const STATUS_TAG: Record<'current' | 'upcoming' | 'past', { color?: string; label: string }> = {
  current: { color: 'green', label: 'Current' },
  upcoming: { color: 'blue', label: 'Upcoming' },
  past: { label: 'Past' },
}

interface Props {
  periods: readonly CleanerHoursSummary[]
  todayIso: string
}

/** Displays a cleaner's recorded capacity periods sorted chronologically with status badges. */
export function CleanerHoursPeriods({ periods, todayIso }: Props) {
  if (periods.length === 0) return null
  const sorted = sortCleanerHours(periods)

  return (
    <Flex
      vertical
      gap={6}
      style={{
        marginBottom: 16,
        padding: '8px 12px',
        borderRadius: 6,
        border: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Recorded periods
      </Typography.Text>
      {sorted.map((entry) => {
        const status = periodStatus(entry.effective_period, todayIso)
        const badge = status ? STATUS_TAG[status] : null
        return (
          <Flex key={entry.id} justify="space-between" align="center" gap={8}>
            <Typography.Text type={status === 'past' ? 'secondary' : undefined}>
              {formatEffectivePeriod(entry.effective_period)}
            </Typography.Text>
            <Flex align="center" gap={6}>
              {badge && <Tag color={badge.color}>{badge.label}</Tag>}
              <Typography.Text strong>{formatHoursLabel(entry.hours)}</Typography.Text>
            </Flex>
          </Flex>
        )
      })}
    </Flex>
  )
}
```

Create `src/features/cleaners/components/CapacityHoursFields.tsx`:

```tsx
import { DatePicker, Form, InputNumber } from 'antd'
import type { Dayjs } from 'dayjs'

interface Props {
  /** True on the Hours modal (always required); false on Create/Edit/Link pages (optional). */
  required: boolean
  hoursLabel?: string
  hoursPlaceholder?: string
}

/**
 * Shared Hours, Effective from, and Effective until form items. When `required` is false, leaving
 * Hours empty disables the date inputs so editing a cleaner's name/companies does not touch hours.
 */
export function CapacityHoursFields({
  required,
  hoursLabel = 'Hours',
  hoursPlaceholder = required ? 'e.g. 40' : 'Optional, e.g. 40',
}: Props) {
  const form = Form.useFormInstance()
  const hours = Form.useWatch('hours', form) as number | null | undefined
  const effectiveFrom = Form.useWatch('effective_from', form) as Dayjs | null | undefined
  const hasHours = hours !== null && hours !== undefined
  const datesEnabled = required || hasHours

  return (
    <>
      <Form.Item
        label={hoursLabel}
        name="hours"
        rules={[
          {
            required,
            type: 'number',
            min: 0,
            message: 'Enter a whole number of hours (0 or more)',
          },
        ]}
      >
        <InputNumber
          min={0}
          precision={0}
          placeholder={hoursPlaceholder}
          style={{ width: '100%' }}
        />
      </Form.Item>
      <Form.Item
        label="Effective from"
        name="effective_from"
        rules={[
          {
            required: datesEnabled,
            message: 'Pick when this change takes effect',
          },
        ]}
      >
        <DatePicker allowClear={false} disabled={!datesEnabled} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item
        label="Effective until"
        name="effective_to"
        extra="Leave blank for ongoing."
        dependencies={['effective_from']}
        rules={[
          ({ getFieldValue }) => ({
            validator: (_rule, end: Dayjs | null | undefined) => {
              if (!datesEnabled || !end) return Promise.resolve()
              const start = getFieldValue('effective_from') as Dayjs | undefined
              if (!start || !end.isBefore(start, 'day')) return Promise.resolve()
              return Promise.reject(new Error('Effective until cannot be before effective from'))
            },
          }),
        ]}
      >
        <DatePicker
          allowClear
          placeholder="Ongoing"
          disabled={!datesEnabled}
          disabledDate={(day) => (effectiveFrom ? day.isBefore(effectiveFrom, 'day') : false)}
          style={{ width: '100%' }}
        />
      </Form.Item>
    </>
  )
}
```

Create `src/features/cleaners/components/CleanerHoursModal.tsx`:

```tsx
import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { App, Form, Modal, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { setCleanerHours } from '@/features/cleaners/api/setCleanerHours'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CleanerHoursPeriods } from '@/features/cleaners/components/CleanerHoursPeriods'
import {
  findCurrentHours,
  formatEffectivePeriod,
  formatHoursLabel,
} from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import type { CleanerListRow } from '@/types/db'

interface FormValues {
  hours: number
  effective_from: Dayjs
  effective_to?: Dayjs | null
}

interface Props {
  cleaner: Pick<
    CleanerListRow,
    'id' | 'first_name' | 'middle_name' | 'last_name' | 'cleaners_hours'
  >
  todayIso: string
  onClose: () => void
}

/**
 * Prompts the user to change a cleaner's allotted capacity hours and choose the effective date
 * range (inclusive start, optional inclusive end for temporary overrides). Mounted only while open.
 */
export function CleanerHoursModal({ cleaner, todayIso, onClose }: Props) {
  const { message } = App.useApp()
  const invalidate = useInvalidate()
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)

  const cleanerName = [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
    .filter(Boolean)
    .join(' ')
  const current = findCurrentHours(cleaner.cleaners_hours, todayIso)

  const onFinish = async (values: FormValues) => {
    setSaving(true)
    try {
      await setCleanerHours(supabase, {
        cleanerId: cleaner.id,
        hours: values.hours,
        effectiveFrom: values.effective_from.format('YYYY-MM-DD'),
        effectiveTo: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void message.success(`Updated capacity hours for ${cleanerName}`)
      onClose()
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title={`Capacity hours — ${cleanerName}`}
      okText="Save hours"
      confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Typography.Paragraph style={{ marginBottom: 12 }}>
        {current
          ? `Current allotted hours: ${formatHoursLabel(current.hours)} (${formatEffectivePeriod(current.effective_period)}). `
          : 'No capacity hours are currently effective. '}
        Do you want to change this cleaner&apos;s hours and choose when it should be effective?
      </Typography.Paragraph>

      <CleanerHoursPeriods periods={cleaner.cleaners_hours} todayIso={todayIso} />

      <Form<FormValues>
        form={form}
        layout="vertical"
        initialValues={{
          hours: current?.hours,
          effective_from: dayjs(todayIso),
          effective_to: null,
        }}
        onFinish={(values) => {
          void onFinish(values)
        }}
      >
        <CapacityHoursFields required />
      </Form>
    </Modal>
  )
}
```

Create `src/features/cleaners/components/CleanerHoursModal.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerHoursModal } from '@/features/cleaners/components/CleanerHoursModal'
import type { CleanerListRow } from '@/types/db'

const setCleanerHours = vi.fn()
const invalidate = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/cleaners/api/setCleanerHours', () => ({
  setCleanerHours: (...args: unknown[]) => setCleanerHours(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
      placeholder,
      disabled,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      placeholder?: string
      disabled?: boolean
    }) => (
      <input
        id={id}
        placeholder={placeholder}
        disabled={disabled}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          const raw = event.target.value.trim()
          onChange?.(raw ? dayjs(raw) : null)
        }}
      />
    ),
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

const cleanerWithHours: CleanerListRow = {
  id: 'k1',
  first_name: 'Aimee',
  middle_name: null,
  last_name: 'Calloway',
  company_cleaners: [],
  cleaners_hours: [
    { id: 'h1', hours: 40, effective_period: '[2026-01-01,)' },
    { id: 'h2', hours: 32, effective_period: '[2027-01-01,)' },
  ],
}

const cleanerWithoutHours: CleanerListRow = {
  id: 'k2',
  first_name: 'Amy',
  middle_name: null,
  last_name: 'Brown',
  company_cleaners: [],
  cleaners_hours: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  setCleanerHours.mockResolvedValue('h3')
})

describe('CleanerHoursModal', () => {
  it('shows current capacity, recorded periods, and pre-fills today as start date', async () => {
    const onClose = vi.fn()
    render(
      <CleanerHoursModal cleaner={cleanerWithHours} todayIso="2026-12-21" onClose={onClose} />,
    )

    expect(screen.getByText('Capacity hours — Aimee Calloway')).toBeInTheDocument()
    expect(screen.getByText(/Current allotted hours: 40 hrs/)).toBeInTheDocument()
    expect(screen.getByText('Current')).toBeInTheDocument()
    expect(screen.getByText('Upcoming')).toBeInTheDocument()
    expect(screen.getByLabelText('Hours')).toHaveValue('40')
    expect(screen.getByLabelText('Effective from')).toHaveValue('2026-12-21')

    await userEvent.clear(screen.getByLabelText('Hours'))
    await userEvent.type(screen.getByLabelText('Hours'), '35')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(setCleanerHours).toHaveBeenCalledWith(
        {},
        {
          cleanerId: 'k1',
          hours: 35,
          effectiveFrom: '2026-12-21',
          effectiveTo: null,
        },
      )
    })
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
    expect(messageSuccess).toHaveBeenCalledWith('Updated capacity hours for Aimee Calloway')
    expect(onClose).toHaveBeenCalled()
  })

  it('allows setting a bounded effective period with an end date', async () => {
    const onClose = vi.fn()
    render(
      <CleanerHoursModal cleaner={cleanerWithoutHours} todayIso="2026-12-21" onClose={onClose} />,
    )

    expect(screen.getByText(/No capacity hours are currently effective/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Hours'), '20')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Effective until'), '2027-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(setCleanerHours).toHaveBeenCalledWith(
        {},
        {
          cleanerId: 'k2',
          hours: 20,
          effectiveFrom: '2027-01-01',
          effectiveTo: '2027-01-15',
        },
      )
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('rejects an end date before the start date', async () => {
    render(
      <CleanerHoursModal cleaner={cleanerWithoutHours} todayIso="2026-12-21" onClose={vi.fn()} />,
    )

    await userEvent.type(screen.getByLabelText('Hours'), '20')
    await userEvent.type(screen.getByLabelText('Effective until'), '2026-12-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    expect(
      await screen.findByText('Effective until cannot be before effective from'),
    ).toBeInTheDocument()
    expect(setCleanerHours).not.toHaveBeenCalled()
  })

  it('stays open and shows the error when saving fails', async () => {
    setCleanerHours.mockRejectedValueOnce(new Error('Permission denied'))
    const onClose = vi.fn()
    render(
      <CleanerHoursModal cleaner={cleanerWithHours} todayIso="2026-12-21" onClose={onClose} />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Permission denied')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
```

**Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaners/components/CleanerHoursModal.test.tsx`
**Expect:** Lint, typecheck, and `CleanerHoursModal.test.tsx` pass.

#### Step 8. Update `CleanerList`, `CleanerCreate`, `CleanerEdit`, `CompanyCleanerCreate`, and their tests

Edit `src/features/cleaners/pages/CleanerList.tsx`:

- Find:
```tsx
import { useDelete, useList } from '@refinedev/core'
import type { HttpError } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { App, Select, Space, Table, Typography } from 'antd'
import type { CleanerCompanyLink, CleanerWithCompanies, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { CLEANER_SORT } from '@/shared/cleaner/cleanerOrder'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
import {
  isCompanyFilterValue,
  matchesCompanyFilter,
  NO_COMPANY,
} from '@/features/cleaners/utils/companyFilter'
import { useUrlIdList } from '@/shared/url/useUrlIdList'

// One row per cleaner. Each company a cleaner works for is a tag, and removing the tag removes
// that link. Companies are chosen when a cleaner is created. Edit and Delete act on the cleaner.
export function CleanerList() {
  // Static Modal.confirm has no antd context, so its dialog never shows. The hook uses the <AntApp> in App.tsx.
  const { modal } = App.useApp()
  // The company filter lives in the URL (?company=...), so refresh and Back keep it (T3C-F38).
  const [companyFilter, setCompanyFilter] = useUrlIdList('company', isCompanyFilterValue)
  const { tableProps, searchFormProps, filters } = useTable<
    CleanerWithCompanies,
    HttpError,
    SearchValues
  >({
    resource: 'cleaners',
    syncWithLocation: true,
    pagination: { mode: 'off' },
    // A new search replaces the old one, so an empty search clears the filter.
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'middle_name', 'last_name']),
    meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' },
    sorters: { initial: [...CLEANER_SORT] },
  })
```
- Replace with:
```tsx
import { useState } from 'react'
import { useCan, useDelete, useList } from '@refinedev/core'
import type { HttpError } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { App, Button, Select, Space, Table, Typography } from 'antd'
import type { CleanerCompanyLink, CleanerListRow, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { CLEANER_SORT } from '@/shared/cleaner/cleanerOrder'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
import { CleanerHoursModal } from '@/features/cleaners/components/CleanerHoursModal'
import {
  findCurrentHours,
  formatHoursLabel,
  todayInTimeZone,
} from '@/features/cleaners/utils/cleanerHours'
import {
  isCompanyFilterValue,
  matchesCompanyFilter,
  NO_COMPANY,
} from '@/features/cleaners/utils/companyFilter'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import { useUrlIdList } from '@/shared/url/useUrlIdList'

// One row per cleaner. Each company a cleaner works for is a tag, and removing the tag removes
// that link. Companies are chosen when a cleaner is created. Hours opens a modal to change
// capacity hours and effective dates. Edit and Delete act on the cleaner.
export function CleanerList() {
  // Static Modal.confirm has no antd context, so its dialog never shows. The hook uses the <AntApp> in App.tsx.
  const { modal } = App.useApp()
  // The company filter lives in the URL (?company=...), so refresh and Back keep it (T3C-F38).
  const [companyFilter, setCompanyFilter] = useUrlIdList('company', isCompanyFilterValue)
  const [hoursTarget, setHoursTarget] = useState<CleanerListRow | null>(null)
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  const { data: canEditHours } = useCan({ resource: 'cleaners_hours', action: 'edit' })
  const { tableProps, searchFormProps, filters } = useTable<
    CleanerListRow,
    HttpError,
    SearchValues
  >({
    resource: 'cleaners',
    syncWithLocation: true,
    pagination: { mode: 'off' },
    // A new search replaces the old one, so an empty search clears the filter.
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'middle_name', 'last_name']),
    meta: {
      select:
        '*, company_cleaners(id, company_id, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
    },
    sorters: { initial: [...CLEANER_SORT] },
  })
```

- Find:
```tsx
      <Table {...tableProps} size="small" dataSource={rows} pagination={false} rowKey="id">
        <Table.Column<CleanerWithCompanies>
          title="Name"
          render={(_, record) =>
            [record.first_name, record.middle_name, record.last_name].filter(Boolean).join(' ')
          }
        />
        <Table.Column<CleanerWithCompanies>
          title="Companies"
          render={(_, record) => {
            const name = [record.first_name, record.last_name].join(' ')
            if (record.company_cleaners.length === 0) {
              return <Typography.Text type="secondary">No company</Typography.Text>
            }
            return (
              <Space wrap>
                {record.company_cleaners.map((link) => (
                  <CompanyTag
                    key={link.id}
                    company={link.companies}
                    closable
                    onClose={(event) => {
                      event.preventDefault()
                      confirmRemove(link, name)
                    }}
                  />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CleanerWithCompanies>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" resource="cleaners" recordItemId={record.id} />
              <DeleteButton hideText size="small" resource="cleaners" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
```
- Replace with:
```tsx
      <Table {...tableProps} size="small" dataSource={rows} pagination={false} rowKey="id">
        <Table.Column<CleanerListRow>
          title="Name"
          render={(_, record) =>
            [record.first_name, record.middle_name, record.last_name].filter(Boolean).join(' ')
          }
        />
        <Table.Column<CleanerListRow>
          title="Companies"
          render={(_, record) => {
            const name = [record.first_name, record.last_name].join(' ')
            if (record.company_cleaners.length === 0) {
              return <Typography.Text type="secondary">No company</Typography.Text>
            }
            return (
              <Space wrap>
                {record.company_cleaners.map((link) => (
                  <CompanyTag
                    key={link.id}
                    company={link.companies}
                    closable
                    onClose={(event) => {
                      event.preventDefault()
                      confirmRemove(link, name)
                    }}
                  />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CleanerListRow>
          title="Hours"
          render={(_, record) => {
            const current = findCurrentHours(record.cleaners_hours, todayIso)
            const label = current
              ? formatHoursLabel(current.hours)
              : canEditHours?.can
                ? 'Set hours'
                : 'Not set'
            return (
              <Button
                type="link"
                size="small"
                style={{ paddingInline: 0 }}
                disabled={!canEditHours?.can}
                onClick={() => {
                  setHoursTarget(record)
                }}
              >
                {label}
              </Button>
            )
          }}
        />
        <Table.Column<CleanerListRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" resource="cleaners" recordItemId={record.id} />
              <DeleteButton hideText size="small" resource="cleaners" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
      {hoursTarget && (
        <CleanerHoursModal
          key={hoursTarget.id}
          cleaner={hoursTarget}
          todayIso={todayIso}
          onClose={() => {
            setHoursTarget(null)
          }}
        />
      )}
    </List>
  )
}
```

Edit `src/features/cleaners/pages/CleanerList.test.tsx`:

- Find:
```tsx
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleanerWithCompanies } from '@/types/db'

const { confirm } = vi.hoisted(() => ({
  confirm: vi.fn<(options: { title: string; onOk?: () => void }) => void>(),
}))
// The dialog comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ modal: { confirm } }) } }
})
```
- Replace with:
```tsx
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleanerListRow } from '@/types/db'

const { confirm, canState } = vi.hoisted(() => ({
  confirm: vi.fn<(options: { title: string; onOk?: () => void }) => void>(),
  canState: { editHours: true },
}))
// The dialog comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ modal: { confirm }, message: { success: vi.fn(), error: vi.fn() } }),
    },
  }
})
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))
```

- Find:
```tsx
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [{ id: TIDY_TEAM_ID, name: 'The Tidy Team' }] } }),
  useDelete: () => ({ mutate: removeLink }),
}))

// A uuid, because the company filter in the URL accepts only uuids (or 'none').
const TIDY_TEAM_ID = '20000000-0000-0000-0000-00000000c001'

const rows: CleanerWithCompanies[] = [
  {
    id: 'k1',
    first_name: 'Zed',
    middle_name: null,
    last_name: 'Adams',
    company_cleaners: [
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: TIDY_TEAM_ID,
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Maids in Pink', color_motif: 'magenta' },
      },
    ],
  },
  { id: 'k2', first_name: 'Amy', middle_name: null, last_name: 'Brown', company_cleaners: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  useTable.mockReturnValue({
    tableProps: { dataSource: rows, pagination: false },
    searchFormProps: {},
  })
})

describe('CleanerList', () => {
  it('asks for the company name and colour with each link', () => {
    renderList()
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaners',
        meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' },
      }),
    )
  })
```
- Replace with:
```tsx
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canState.editHours } }),
  useInvalidate: () => vi.fn().mockResolvedValue(undefined),
  useList: () => ({ result: { data: [{ id: TIDY_TEAM_ID, name: 'The Tidy Team' }] } }),
  useDelete: () => ({ mutate: removeLink }),
}))

// A uuid, because the company filter in the URL accepts only uuids (or 'none').
const TIDY_TEAM_ID = '20000000-0000-0000-0000-00000000c001'

const rows: CleanerListRow[] = [
  {
    id: 'k1',
    first_name: 'Zed',
    middle_name: null,
    last_name: 'Adams',
    company_cleaners: [
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: TIDY_TEAM_ID,
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Maids in Pink', color_motif: 'magenta' },
      },
    ],
    cleaners_hours: [{ id: 'h1', hours: 40, effective_period: '[2020-01-01,)' }],
  },
  {
    id: 'k2',
    first_name: 'Amy',
    middle_name: null,
    last_name: 'Brown',
    company_cleaners: [],
    cleaners_hours: [],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  canState.editHours = true
  useTable.mockReturnValue({
    tableProps: { dataSource: rows, pagination: false },
    searchFormProps: {},
  })
})

describe('CleanerList', () => {
  it('asks for company links and capacity hours with each cleaner', () => {
    renderList()
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaners',
        meta: {
          select:
            '*, company_cleaners(id, company_id, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
        },
      }),
    )
  })
```

- Find:
```tsx
  it('applies the company filter from the URL', () => {
    // The Tidy Team links only to Zed Adams, so Amy Brown (no company) drops out.
    renderList(`/cleaners?company=${TIDY_TEAM_ID}`)
    expect(screen.getByRole('row', { name: /Zed Adams/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Amy Brown/ })).not.toBeInTheDocument()
  })
})
```
- Replace with:
```tsx
  it('applies the company filter from the URL', () => {
    // The Tidy Team links only to Zed Adams, so Amy Brown (no company) drops out.
    renderList(`/cleaners?company=${TIDY_TEAM_ID}`)
    expect(screen.getByRole('row', { name: /Zed Adams/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Amy Brown/ })).not.toBeInTheDocument()
  })

  it('shows the Hours column as a button and opens the capacity hours modal on click', async () => {
    renderList()
    expect(screen.getByRole('columnheader', { name: 'Hours' })).toBeInTheDocument()

    const zedRow = screen.getByRole('row', { name: /Zed Adams/ })
    const zedButton = within(zedRow).getByRole('button', { name: '40 hrs' })
    expect(zedButton).toBeEnabled()

    const amyRow = screen.getByRole('row', { name: /Amy Brown/ })
    expect(within(amyRow).getByRole('button', { name: 'Set hours' })).toBeEnabled()

    await userEvent.click(zedButton)
    expect(await screen.findByText('Capacity hours — Zed Adams')).toBeInTheDocument()
  })

  it('disables the Hours button for read-only users', () => {
    canState.editHours = false
    renderList()
    const zedRow = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(zedRow).getByRole('button', { name: '40 hrs' })).toBeDisabled()
    const amyRow = screen.getByRole('row', { name: /Amy Brown/ })
    expect(within(amyRow).getByRole('button', { name: 'Not set' })).toBeDisabled()
  })
})
```

Edit `src/features/cleaners/pages/CleanerCreate.tsx` (lines 1-99):

- Find:
```tsx
import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Form, Input, Select } from 'antd'
import { useNavigate } from 'react-router'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import { supabase } from '@/shared/supabase'
import type { Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
}

export function CleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await createCleanerWithCompanies(supabase, {
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => {
          void save(values)
        }}
      >
```
- Replace with:
```tsx
import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Form, Input, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export function CleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await createCleanerWithCompanies(supabase, {
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          effective_from: dayjs(todayInTimeZone(timeZone)),
          effective_to: null,
        }}
        onFinish={(values) => {
          void save(values)
        }}
      >
```

- Find:
```tsx
        <Form.Item label="Companies" name="company_ids">
          <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
        </Form.Item>
      </Form>
    </Create>
  )
}
```
- Replace with:
```tsx
        <Form.Item label="Companies" name="company_ids">
          <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
        </Form.Item>
        <CapacityHoursFields required={false} hoursLabel="Capacity hours" />
      </Form>
    </Create>
  )
}
```

Edit `src/features/cleaners/pages/CleanerCreate.test.tsx`:

- Find:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'
```
- Replace with:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'
```

- Find:
```tsx
// The error toast comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})
```
- Replace with:
```tsx
// The error toast comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
      disabled,
      placeholder,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      disabled?: boolean
      placeholder?: string
    }) => (
      <input
        id={id}
        disabled={disabled}
        placeholder={placeholder}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          const raw = event.target.value.trim()
          onChange?.(raw ? dayjs(raw) : null)
        }}
      />
    ),
    App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) },
  }
})
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))
```

- Find:
```tsx
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ company_ids: [] }),
    )
  })
```
- Replace with:
```tsx
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        company_ids: [],
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      }),
    )
  })

  it('saves initial capacity hours and effective dates when entered', async () => {
    render(<CleanerCreate />)
    await fillName()
    expect(screen.getByLabelText('Effective from')).toBeDisabled()

    await userEvent.type(screen.getByLabelText('Capacity hours'), '40')
    expect(screen.getByLabelText('Effective from')).toBeEnabled()
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Effective until'), '2027-06-30')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        hours: 40,
        effectiveFrom: '2027-01-01',
        effectiveTo: '2027-06-30',
      }),
    )
  })
```

Edit `src/features/cleaners/pages/CleanerEdit.tsx`:

- Find:
```tsx
import { useState } from 'react'
import { useInvalidate, useOne } from '@refinedev/core'
import { Edit, useSelect } from '@refinedev/antd'
import { App, Form, Input, Select } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import { supabase } from '@/shared/supabase'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
}

// The cleaner with the ids of the companies they are linked to.
type CleanerWithLinks = Cleaner & { company_cleaners: { company_id: string }[] }

export function CleanerEdit() {
  const { id = '' } = useParams<{ id: string }>()
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { result: cleaner, query } = useOne<CleanerWithLinks>({
    resource: 'cleaners',
    id,
    meta: { select: '*, company_cleaners(company_id)' },
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await updateCleanerWithCompanies(supabase, {
        id,
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
      isLoading={query.isLoading}
    >
      {cleaner && (
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            first_name: cleaner.first_name,
            middle_name: cleaner.middle_name,
            last_name: cleaner.last_name,
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
          }}
```
- Replace with:
```tsx
import { useState } from 'react'
import { useInvalidate, useOne } from '@refinedev/core'
import { Edit, useSelect } from '@refinedev/antd'
import { App, Form, Input, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate, useParams } from 'react-router'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CleanerHoursPeriods } from '@/features/cleaners/components/CleanerHoursPeriods'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, CleanerHoursSummary, Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

// The cleaner with their company links and capacity hours periods.
type CleanerWithLinks = Cleaner & {
  company_cleaners: { company_id: string }[]
  cleaners_hours: CleanerHoursSummary[]
}

export function CleanerEdit() {
  const { id = '' } = useParams<{ id: string }>()
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { result: cleaner, query } = useOne<CleanerWithLinks>({
    resource: 'cleaners',
    id,
    meta: {
      select: '*, company_cleaners(company_id), cleaners_hours(id, hours, effective_period)',
    },
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await updateCleanerWithCompanies(supabase, {
        id,
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
      isLoading={query.isLoading}
    >
      {cleaner && (
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            first_name: cleaner.first_name,
            middle_name: cleaner.middle_name,
            last_name: cleaner.last_name,
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
            hours: null,
            effective_from: dayjs(todayIso),
            effective_to: null,
          }}
```

- Find:
```tsx
          <Form.Item label="Companies" name="company_ids">
            <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
          </Form.Item>
        </Form>
      )}
    </Edit>
  )
}
```
- Replace with:
```tsx
          <Form.Item label="Companies" name="company_ids">
            <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
          </Form.Item>
          <CleanerHoursPeriods periods={cleaner.cleaners_hours} todayIso={todayIso} />
          <CapacityHoursFields
            required={false}
            hoursLabel="Change capacity hours"
            hoursPlaceholder="Leave blank to keep current"
          />
        </Form>
      )}
    </Edit>
  )
}
```

Edit `src/features/cleaners/pages/CleanerEdit.test.tsx`:

- Find:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'
```
- Replace with:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'
```

- Find:
```tsx
// The cleaner as the page loads it: Ada is linked to The Tidy Team only.
const cleaner = {
  id: 'k1',
  first_name: 'Ada',
  middle_name: null,
  last_name: 'Lovelace',
  company_cleaners: [{ company_id: 'co1' }],
}

vi.mock('@/features/cleaners/api/updateCleanerWithCompanies', () => ({
  updateCleanerWithCompanies: (...args: unknown[]) =>
    updateCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})
```
- Replace with:
```tsx
// The cleaner as the page loads it: Ada is linked to The Tidy Team only.
const cleaner = {
  id: 'k1',
  first_name: 'Ada',
  middle_name: null,
  last_name: 'Lovelace',
  company_cleaners: [{ company_id: 'co1' }],
  cleaners_hours: [{ id: 'h1', hours: 40, effective_period: '[2020-01-01,)' }],
}

vi.mock('@/features/cleaners/api/updateCleanerWithCompanies', () => ({
  updateCleanerWithCompanies: (...args: unknown[]) =>
    updateCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
      disabled,
      placeholder,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      disabled?: boolean
      placeholder?: string
    }) => (
      <input
        id={id}
        disabled={disabled}
        placeholder={placeholder}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          const raw = event.target.value.trim()
          onChange?.(raw ? dayjs(raw) : null)
        }}
      />
    ),
    App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) },
  }
})
```

- Find:
```tsx
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: ['co2'],
      }),
    )
```
- Replace with:
```tsx
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: ['co2'],
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      }),
    )
```

- Find:
```tsx
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })
})
```
- Replace with:
```tsx
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('shows recorded periods and sends new capacity hours when entered', async () => {
    render(<CleanerEdit />)
    expect(screen.getByText('Recorded periods')).toBeInTheDocument()
    expect(screen.getByText('40 hrs')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Change capacity hours'), '32')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-02-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        hours: 32,
        effectiveFrom: '2027-02-01',
        effectiveTo: null,
      }),
    )
  })
})
```

Edit `src/features/cleaners/pages/CompanyCleanerCreate.tsx` (replace the full file content via find/replace):

- Find:
```tsx
import { useCreateMany } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { Form, Select } from 'antd'
import { useNavigate } from 'react-router'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  cleaner_id: string
  company_ids: string[]
}

export function CompanyCleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const { mutate: createLinks, mutation } = useCreateMany()
  const { selectProps: cleanerSelectProps } = useSelect<Cleaner>({
    resource: 'cleaners',
    optionLabel: (cleaner) => `${cleaner.first_name} ${cleaner.last_name}`,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'middle_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  return (
    <Create
      resource="cleaners"
      title="Add companies"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: mutation.isPending,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={({ cleaner_id, company_ids }) => {
          createLinks(
            {
              resource: 'company_cleaners',
              values: company_ids.map((company_id) => ({ cleaner_id, company_id })),
            },
            {
              onSuccess: () => {
                void navigate('/cleaners')
              },
            },
          )
        }}
      >
        <Form.Item
          label="Cleaner"
          name="cleaner_id"
          rules={[{ required: true, message: 'Choose the cleaner' }]}
        >
          <Select {...cleanerSelectProps} placeholder="Cleaner" />
        </Form.Item>
        <Form.Item
          label="Companies"
          name="company_ids"
          rules={[{ required: true, message: 'Choose at least one company' }]}
        >
          <Select {...companySelectProps} mode="multiple" placeholder="Companies" />
        </Form.Item>
      </Form>
    </Create>
  )
}
```
- Replace with:
```tsx
import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Form, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  cleaner_id: string
  company_ids: string[]
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export function CompanyCleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { selectProps: cleanerSelectProps } = useSelect<Cleaner>({
    resource: 'cleaners',
    optionLabel: (cleaner) => `${cleaner.first_name} ${cleaner.last_name}`,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'middle_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await linkCleanerCompanies(supabase, {
        cleanerId: values.cleaner_id,
        companyIds: values.company_ids,
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create
      resource="cleaners"
      title="Add companies"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          effective_from: dayjs(todayInTimeZone(timeZone)),
          effective_to: null,
        }}
        onFinish={(values) => {
          void save(values)
        }}
      >
        <Form.Item
          label="Cleaner"
          name="cleaner_id"
          rules={[{ required: true, message: 'Choose the cleaner' }]}
        >
          <Select {...cleanerSelectProps} placeholder="Cleaner" />
        </Form.Item>
        <Form.Item
          label="Companies"
          name="company_ids"
          rules={[{ required: true, message: 'Choose at least one company' }]}
        >
          <Select {...companySelectProps} mode="multiple" placeholder="Companies" />
        </Form.Item>
        <CapacityHoursFields required={false} hoursLabel="Capacity hours" />
      </Form>
    </Create>
  )
}
```

Edit `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`:

- Find:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCleanerCreate } from '@/features/cleaners/pages/CompanyCleanerCreate'

const createLinks = vi.fn()
const navigate = vi.fn()
const useSelect = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void }
  }) => (
    <div>
      {children}
      <button onClick={saveButtonProps.onClick}>Save</button>
    </div>
  ),
  useSelect: (options: { resource: string }) => useSelect(options) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useCreateMany: () => ({ mutate: createLinks, mutation: { isPending: false } }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
```
- Replace with:
```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCleanerCreate } from '@/features/cleaners/pages/CompanyCleanerCreate'

const linkCleanerCompanies = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const useSelect = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

vi.mock('@/features/cleaners/api/linkCleanerCompanies', () => ({
  linkCleanerCompanies: (...args: unknown[]) => linkCleanerCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
      disabled,
      placeholder,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      disabled?: boolean
      placeholder?: string
    }) => (
      <input
        id={id}
        disabled={disabled}
        placeholder={placeholder}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          const raw = event.target.value.trim()
          onChange?.(raw ? dayjs(raw) : null)
        }}
      />
    ),
    App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) },
  }
})
vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void }
  }) => (
    <div>
      {children}
      <button onClick={saveButtonProps.onClick}>Save</button>
    </div>
  ),
  useSelect: (options: { resource: string }) => useSelect(options) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
```

- Find:
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  useSelect.mockImplementation((args: { resource: 'cleaners' | 'companies' }) => ({
    selectProps: { options: options[args.resource] },
  }))
})
```
- Replace with:
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  linkCleanerCompanies.mockResolvedValue(undefined)
  useSelect.mockImplementation((args: { resource: 'cleaners' | 'companies' }) => ({
    selectProps: { options: options[args.resource] },
  }))
})
```

- Find:
```tsx
  it('saves one link per chosen company in a single request, then returns to the list', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createLinks).toHaveBeenCalledTimes(1)
    })
    const [request, callbacks] = createLinks.mock.calls[0] as [unknown, { onSuccess: () => void }]
    expect(request).toEqual({
      resource: 'company_cleaners',
      values: [
        { cleaner_id: 'k1', company_id: 'co1' },
        { cleaner_id: 'k1', company_id: 'co2' },
      ],
    })
    callbacks.onSuccess()
    expect(navigate).toHaveBeenCalledWith('/cleaners')
  })

  it('does not save until a company is chosen', async () => {
    render(<CompanyCleanerCreate />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Choose at least one company')).toBeInTheDocument()
    expect(createLinks).not.toHaveBeenCalled()
  })
})
```
- Replace with:
```tsx
  it('links chosen companies in one call without changing hours when blank', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1', 'co2'],
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      },
    )
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
  })

  it('saves optional capacity hours and effective dates alongside company links', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.type(screen.getByLabelText('Capacity hours'), '30')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-03-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1'],
        hours: 30,
        effectiveFrom: '2027-03-01',
        effectiveTo: null,
      },
    )
  })

  it('does not save until a company is chosen', async () => {
    render(<CompanyCleanerCreate />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Choose at least one company')).toBeInTheDocument()
    expect(linkCleanerCompanies).not.toHaveBeenCalled()
  })
})
```

**Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaners/`
**Expect:** Zero lint/type errors and all tests in `src/features/cleaners/` pass without `.env.local`.

#### Step 9. Full format, env-less Vitest, and full repo gate

```bash
pnpm exec prettier --check \
  supabase/config.jsonc \
  src/app/providers/accessControlProvider.ts \
  src/app/providers/accessControlProvider.test.ts \
  src/types/db.ts \
  src/features/cleaners/api/types.ts \
  src/features/cleaners/api/createCleanerWithCompanies.ts \
  src/features/cleaners/api/createCleanerWithCompanies.test.ts \
  src/features/cleaners/api/updateCleanerWithCompanies.ts \
  src/features/cleaners/api/updateCleanerWithCompanies.test.ts \
  src/features/cleaners/api/setCleanerHours.ts \
  src/features/cleaners/api/setCleanerHours.test.ts \
  src/features/cleaners/api/linkCleanerCompanies.ts \
  src/features/cleaners/api/linkCleanerCompanies.test.ts \
  src/features/cleaners/utils/cleanerHours.ts \
  src/features/cleaners/utils/cleanerHours.test.ts \
  src/features/cleaners/components/CleanerHoursPeriods.tsx \
  src/features/cleaners/components/CapacityHoursFields.tsx \
  src/features/cleaners/components/CleanerHoursModal.tsx \
  src/features/cleaners/components/CleanerHoursModal.test.tsx \
  src/features/cleaners/pages/CleanerList.tsx \
  src/features/cleaners/pages/CleanerList.test.tsx \
  src/features/cleaners/pages/CleanerCreate.tsx \
  src/features/cleaners/pages/CleanerCreate.test.tsx \
  src/features/cleaners/pages/CleanerEdit.tsx \
  src/features/cleaners/pages/CleanerEdit.test.tsx \
  src/features/cleaners/pages/CompanyCleanerCreate.tsx \
  src/features/cleaners/pages/CompanyCleanerCreate.test.tsx && \
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && \
pnpm test:all
```

**Expect:**

- Prettier check reports all listed files match formatting (`All matched files use Prettier code style.`).
- Env-less `vitest run` passes 100%.
- `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) exits `0`.

## Rollback

If anything fails mid-implementation before committing:

```bash
git checkout -- \
  AGENTS.md \
  supabase/config.jsonc \
  src/app/providers/accessControlProvider.ts \
  src/app/providers/accessControlProvider.test.ts \
  src/types/db.ts \
  src/features/cleaners/api/types.ts \
  src/features/cleaners/api/createCleanerWithCompanies.ts \
  src/features/cleaners/api/updateCleanerWithCompanies.ts \
  src/features/cleaners/pages/CleanerList.tsx \
  src/features/cleaners/pages/CleanerList.test.tsx \
  src/features/cleaners/pages/CleanerCreate.tsx \
  src/features/cleaners/pages/CleanerCreate.test.tsx \
  src/features/cleaners/pages/CleanerEdit.tsx \
  src/features/cleaners/pages/CleanerEdit.test.tsx \
  src/features/cleaners/pages/CompanyCleanerCreate.tsx \
  src/features/cleaners/pages/CompanyCleanerCreate.test.tsx
rm -f \
  supabase/migrations/0086_cleaners_hours.sql \
  supabase/tests/database/cleaners_hours.test.sql \
  supabase/seeds/25_cleaners_hours.sql \
  supabase/tests/database/cleaners_hours_seed.test.sql \
  src/features/cleaners/api/createCleanerWithCompanies.test.ts \
  src/features/cleaners/api/updateCleanerWithCompanies.test.ts \
  src/features/cleaners/api/setCleanerHours.ts \
  src/features/cleaners/api/setCleanerHours.test.ts \
  src/features/cleaners/api/linkCleanerCompanies.ts \
  src/features/cleaners/api/linkCleanerCompanies.test.ts \
  src/features/cleaners/utils/cleanerHours.ts \
  src/features/cleaners/utils/cleanerHours.test.ts \
  src/features/cleaners/components/CleanerHoursPeriods.tsx \
  src/features/cleaners/components/CapacityHoursFields.tsx \
  src/features/cleaners/components/CleanerHoursModal.tsx \
  src/features/cleaners/components/CleanerHoursModal.test.tsx
pnpm exec supabase db reset --yes && pnpm db:types
```

## Conventional commits

- **Branch:** `feat/T3C-B94-F95-S96-Cleaners-Capacity-Hours`
- **PR title:** `feat(web,db): add cleaner capacity hours table, seed, and forms`

Ordered commits (stage explicit paths only, never `git add -A`):

1. `feat(db): add cleaners_hours table and capacity hours rpcs`
   - Files: `supabase/migrations/0086_cleaners_hours.sql`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-B94`
2. `test(db): add cleaners_hours pgTAP tests`
   - Files: `supabase/tests/database/cleaners_hours.test.sql`
   - Footer: `Refs: T3C-B94`
3. `feat(db): seed capacity hours for seeded cleaners`
   - Files: `supabase/seeds/25_cleaners_hours.sql`, `supabase/config.jsonc`, `AGENTS.md`
   - Footer: `Refs: T3C-S96`
4. `test(db): add cleaners_hours seed pgTAP tests`
   - Files: `supabase/tests/database/cleaners_hours_seed.test.sql`
   - Footer: `Refs: T3C-S96`
5. `feat(web): add cleaner capacity hours column, modal, and form fields`
   - Files: `src/app/providers/accessControlProvider.ts`, `src/types/db.ts`, `src/features/cleaners/api/types.ts`, `src/features/cleaners/api/createCleanerWithCompanies.ts`, `src/features/cleaners/api/updateCleanerWithCompanies.ts`, `src/features/cleaners/api/setCleanerHours.ts`, `src/features/cleaners/api/linkCleanerCompanies.ts`, `src/features/cleaners/utils/cleanerHours.ts`, `src/features/cleaners/components/CleanerHoursPeriods.tsx`, `src/features/cleaners/components/CapacityHoursFields.tsx`, `src/features/cleaners/components/CleanerHoursModal.tsx`, `src/features/cleaners/pages/CleanerList.tsx`, `src/features/cleaners/pages/CleanerCreate.tsx`, `src/features/cleaners/pages/CleanerEdit.tsx`, `src/features/cleaners/pages/CompanyCleanerCreate.tsx`
   - Footer: `Refs: T3C-F95`
6. `test(web): add unit and component tests for cleaner hours`
   - Files: `src/app/providers/accessControlProvider.test.ts`, `src/features/cleaners/api/createCleanerWithCompanies.test.ts`, `src/features/cleaners/api/updateCleanerWithCompanies.test.ts`, `src/features/cleaners/api/setCleanerHours.test.ts`, `src/features/cleaners/api/linkCleanerCompanies.test.ts`, `src/features/cleaners/utils/cleanerHours.test.ts`, `src/features/cleaners/components/CleanerHoursModal.test.tsx`, `src/features/cleaners/pages/CleanerList.test.tsx`, `src/features/cleaners/pages/CleanerCreate.test.tsx`, `src/features/cleaners/pages/CleanerEdit.test.tsx`, `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`
   - Footer: `Refs: T3C-F95`
