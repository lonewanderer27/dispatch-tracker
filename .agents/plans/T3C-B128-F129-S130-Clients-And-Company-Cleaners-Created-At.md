# T3C-B128 / T3C-F129 / T3C-S130 Add created_at to clients and company_cleaners

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Tracks tickets **T3C-B128** (Backend: Created At Field for Clients and Companies), **T3C-F129** (Frontend: Created At Field for Clients and Companies), and **T3C-S130** (Seed: populate realistic `created_at` dates for seeded clients and cleaners).
- `public.clients` (`0007_clients.sql`) and `public.company_cleaners` (`0010_company_cleaners.sql`) are two of the few tables without a `created_at` timestamp column.
- Adding `created_at` to `public.clients` records when each client was added, surfaces a sortable `Created` column on the Clients list, and shows the read-only creation date on the View Client and Edit Client pages.
- Adding `created_at` to `public.company_cleaners` serves as the cleaner's **started working at** date for each company they work for, defaulting to `now()` when linked while allowing Admins to set or backdate it on Cleaner Create, Cleaner Edit, and Add Companies, and displaying it per company on the Cleaners list.
- Updating `supabase/seeds/08_clients.sql` and `supabase/seeds/11_company_cleaners.sql` gives seeded cleaners realistic staggered onboarding dates (2024–2026) and seeded clients realistic staggered acquisition dates (2025–2026, prior to their jobs) so future onboarding and client growth charts reflect realistic historical timelines.

## Facts (verified 2026-12-29)

1. Latest migration in `supabase/migrations/`: `0102_profiles_updated_at_and_display_name_check.sql`. Next free number: `0103`.
2. `supabase/migrations/0007_clients.sql` lines 3-7 define `public.clients` with `(id, company_id, name)` and no `created_at`.
3. `supabase/migrations/0010_company_cleaners.sql` lines 3-8 define `public.company_cleaners` with `(id, cleaner_id, company_id)` and no `created_at`; lines 20-35 grant `select, insert, update, delete` via `has_permission('company_cleaners', ...)`.
4. `supabase/migrations/0077_get_clients_company_filter.sql` lines 14-126 define `get_clients(text, text, text, integer, integer, uuid[])`, allowing `p_sort_by in ('name', 'company')` and returning `(id, name, company_id, company_name, company_color, preferred_cleaners, contacts, total_count)`.
5. `supabase/migrations/0086_cleaners_hours.sql` lines 243-300 define `link_cleaner_companies(uuid, uuid[], integer, date, date)`.
6. `supabase/migrations/0088_require_cleaner_hours.sql` lines 4-95 define the latest `create_and_assign_cleaners(text, text, text, uuid[], integer, date, date)` and `update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date)`.
7. `supabase/seeds/08_clients.sql` lines 8-24 insert 11 clients omitting `created_at`; `supabase/seeds/11_company_cleaners.sql` lines 6-22 insert 10 `company_cleaners` links for `The Tidy Team` omitting `created_at`. `supabase/seeds/13_cleaning_jobs.sql` schedules demo jobs for those clients starting `2026-09-07`, and `supabase/seeds/25_cleaners_hours.sql` sets capacity hours effective `2026-11-01`.
8. `src/shared/time-zone/timeZone.ts` lines 1-42 export `formatSchedule` and `scheduleIsoDate`.
9. `src/features/clients/utils/clientQuery.ts` line 2 defines `ClientSortKey = 'name' | 'company'`; `src/features/clients/utils/clientUrlQuery.ts` line 13 defines `SORT_KEYS: readonly ClientSortKey[] = ['name', 'company']`.
10. `src/features/clients/api/fetchClients.ts` lines 11-48 define `ClientPageRow` and `fetchClients` returning `{ rows: ClientListRow[], total }`.
11. `src/features/clients/api/fetchClient.ts` lines 4-13 define `CLIENT_SELECT` and `ClientDetail`; `src/features/clients/pages/ClientShow.tsx` lines 270-288 render the Client overview `Descriptions` card (`Name`, `Company`, `Preferred cleaners`) and `src/features/clients/pages/ClientShow.test.tsx` lines 85-106 define `CLIENT: ClientDetail`.
12. `src/features/clients/pages/ClientList.tsx` lines 30-32 define `isSortKey` and lines 219-293 render the table columns (`Name`, `Company`, `Contact`, `Properties`, `Preferred cleaners`, `Actions`); `ClientList.tsx` currently does not import `supabase` or `usePreferredTimeZone`. `src/features/clients/pages/ClientList.test.tsx` lines 70-115 define `rows: ClientListRow[]`.
13. `src/features/clients/pages/ClientEdit.tsx` lines 1-134 use `useForm<Client, HttpError, ClientFormValues>({ action: 'edit' })`, where `query?.data?.data` holds the loaded `Client` row. There is no `ClientEdit.test.tsx` yet.
14. `src/features/cleaners/api/types.ts` lines 1-21 define `NewCleanerInput`, `CleanerUpdateInput`, and `LinkCleanerCompaniesInput`; `createCleanerWithCompanies.ts`, `updateCleanerWithCompanies.ts`, and `linkCleanerCompanies.ts` call the corresponding RPCs.
15. `src/features/cleaners/pages/CleanerList.tsx` line 51 selects `'*, company_cleaners(id, company_id, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)'` and lines 102-125 render each `CompanyTag` in the `Companies` column.
16. `src/features/cleaners/pages/CleanerEdit.tsx` line 27 defines `company_cleaners: { company_id: string }[]` and line 45 selects `'*, company_cleaners(company_id), cleaners_hours(id, hours, effective_period)'`.
17. `src/features/cleaners/pages/CleanerCreate.tsx` (lines 120-122), `CleanerEdit.tsx` (lines 145-147), and `CompanyCleanerCreate.tsx` (lines 103-107) each render `<Select {...companySelectProps} mode="multiple" ... />` for `company_ids`.
18. `src/features/cleaners/utils/companyFilter.test.ts` lines 8-20 construct `CleanerWithCompanies` fixtures; `src/features/cleaners/pages/CleanerList.test.tsx` lines 66-96 construct `CleanerListRow` fixtures; `src/features/cleaners/pages/CleanerEdit.test.tsx` lines 15-22 construct the `cleaner` fixture.

## Decisions already made (do not reopen)

- **Column type and defaults:** Both `public.clients.created_at` and `public.company_cleaners.created_at` are `timestamptz not null default now()`.
- **Local seed data (T3C-S130):** `supabase/seeds/08_clients.sql` populates staggered `created_at` timestamps across October 2025 – December 2026 (prior to each client's earliest cleaning job in `13_cleaning_jobs.sql`), and `supabase/seeds/11_company_cleaners.sql` populates staggered `created_at` timestamps at `12:00` `America/Edmonton` across June 2024 – August 2026 (prior to the September 2026 demo jobs and `2026-11-01` capacity hours). Existing `refresh-seed-dates` scripts only shift `13_cleaning_jobs.sql`, `23_invoices.sql`, and `26_recurring_cleaning_jobs.sql` and are left untouched.
- **Clients `created_at` is auto-set and read-only:** `save_client` and `create_cleaning_job` continue to rely on `default now()`. `get_clients` returns `created_at` (before `total_count`) and adds `'created_at'` to `p_sort_by`. `ClientList` shows a sortable `Created` column formatted as a calendar date (`formatDate`) with the full timestamp (`formatSchedule`) in the tooltip, `ClientShow` displays the read-only `Created` row in its Client overview `Descriptions` card, and `ClientEdit` displays the read-only `Created` date below the top row.
- **`company_cleaners.created_at` serves as "started working at date" and is editable:**
  - `create_and_assign_cleaners`, `update_cleaner_and_companies`, and `link_cleaner_companies` keep all existing positional parameters and add a single trailing optional parameter `p_company_started_at jsonb default null` (mapping `company_id` UUID string -> ISO timestamp string).
  - When `p_company_started_at` is `null` or omits a `company_id`: new `company_cleaners` rows default to `now()`, and existing rows in `update_cleaner_and_companies` / `link_cleaner_companies` keep their existing `created_at`.
  - When `p_company_started_at` provides a non-blank timestamp for a `company_id`: `insert` uses that timestamp, and `on conflict (cleaner_id, company_id) do update set created_at = excluded.created_at` updates the existing row's `created_at`.
  - `p_company_started_at` values are validated via `public.parse_timestamptz_param(text, text)` (raising `22023` with a plain-English message on invalid input).
- **UI input and timestamp conversion for "Started working at":**
  - A shared `CompanyLinksFields` component (`src/features/cleaners/components/CompanyLinksFields.tsx`) renders the `Companies` multi-select and one `DatePicker` per selected company (`"<Company Name> started working at"`, `allowClear={false}`, defaulting to `dayjs(todayIso)`).
  - Picked calendar dates convert to noon (`12:00:00`) in the user's preferred time zone (`startedAtToIso`) so the calendar day stays consistent without midnight timezone drift.
  - On `CleanerEdit`, unchanged existing company links are omitted from `p_company_started_at` so their original `created_at` timestamp is preserved verbatim.
  - `CleanerList` displays `Started <date>` beside each company pill (`CompanyTag` keeps its exact company-name text) with the full timestamp on hover.
- **Tests must not need `.env.local`:** All Vitest tests run with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY=` by mocking `@/shared/supabase` and `@/shared/time-zone/usePreferredTimeZone`.

### Open questions (do not block)

- None.

## Out of scope

- Making `clients.created_at` user-editable in forms or `save_client`.
- Adding a `created_at` filter to `ClientList` or `CleanerList`.
- Modifying `refresh-seed-dates` or shifting `13_cleaning_jobs.sql` / `23_invoices.sql` / `26_recurring_cleaning_jobs.sql`.
- Adding a new standalone Playwright spec (keeping the E2E suite lean per ADR 0012; `e2e/clients.spec.ts` only checks the `Created` column header).

---

## Steps

### Phase 1: Database migration, generated types, and pgTAP tests (T3C-B128)

0. **Baseline & backup check.**
   - Run `git status --short` and check the current branch and latest migration.
   - If targeting a persistent database, take a `pg_dump` backup first; locally `pnpm db:reset` resets the dev database.
   - **Gate:** `ls supabase/migrations/ | tail -n 3`
   - **Expect:** `0102_profiles_updated_at_and_display_name_check.sql` is the last file in `supabase/migrations/`. If not, stop and report.

1. **Create migration `supabase/migrations/0103_clients_and_company_cleaners_created_at.sql`.**

```sql
-- 0103_clients_and_company_cleaners_created_at: add created_at to clients and company_cleaners
-- (where it serves as the cleaner's started-working-at date for that company), expose created_at
-- and sorting on get_clients, and accept optional per-company start timestamps in cleaner RPCs.

-- 1. Columns.
alter table public.clients
  add column created_at timestamptz not null default now();

create index clients_created_at_idx on public.clients (created_at);

alter table public.company_cleaners
  add column created_at timestamptz not null default now();


-- 2. Timestamp parsing helper for optional started-working-at inputs.
create or replace function public.parse_timestamptz_param(p_value text, p_label text default 'Date')
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  v_trimmed text := nullif(trim(coalesce(p_value, '')), '');
begin
  if v_trimmed is null then
    return null;
  end if;
  return v_trimmed::timestamptz;
exception
  when invalid_datetime_format or datetime_field_overflow then
    raise exception '% must be a valid timestamp', p_label using errcode = '22023';
end;
$$;

revoke execute on function public.parse_timestamptz_param(text, text) from public, anon;
grant  execute on function public.parse_timestamptz_param(text, text) to authenticated;


-- 3. Clients list RPC: return created_at and allow sorting by created_at.
drop function if exists public.get_clients(text, text, text, integer, integer, uuid[]);

create or replace function public.get_clients(
  p_search      text    default null,
  p_sort_by     text    default 'name',
  p_sort_dir    text    default 'asc',
  p_page        integer default 1,
  p_page_size   integer default 10,
  p_company_ids uuid[]  default null
)
returns table (
  id                 uuid,
  name               text,
  company_id         uuid,
  company_name       text,
  company_color      text,
  preferred_cleaners jsonb,
  contacts           jsonb,
  created_at         timestamptz,
  total_count        bigint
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
begin
  if p_sort_by is null or p_sort_by not in ('name', 'company', 'created_at') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select c.id, c.name, c.company_id, c.created_at, co.name as company_name, co.color_motif as company_color
    from public.clients c
    join public.companies co on co.id = c.company_id
    where (p_company_ids is null or c.company_id = any(p_company_ids))
    and not exists (
      select 1
      from unnest(v_words) as w
      where strpos(lower(c.name), w) = 0
        and strpos(lower(public.contact_search(c)), w) = 0
    )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'name'       and p_sort_dir = 'asc'  then lower(f.name) end asc  nulls last,
          case when p_sort_by = 'name'       and p_sort_dir = 'desc' then lower(f.name) end desc nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'asc'  then lower(f.company_name) end asc  nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'desc' then lower(f.company_name) end desc nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'asc'  then f.created_at end asc  nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'desc' then f.created_at end desc nulls last,
          f.id
      ) as pos
    from filtered f
  )
  select
    f.id,
    f.name,
    f.company_id,
    f.company_name,
    f.company_color,
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'cleaner_id', pc.cleaner_id,
          'cleaners', jsonb_build_object(
            'id', cl.id,
            'first_name', cl.first_name,
            'middle_name', cl.middle_name,
            'last_name', cl.last_name
          )
        )
        order by cl.first_name, cl.last_name, cl.id
      ), '[]'::jsonb)
      from public.preferred_cleaners pc
      join public.cleaners cl on cl.id = pc.cleaner_id
      where pc.client_id = f.id
    ),
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', k.id,
          'first_name', k.first_name,
          'last_name', k.last_name,
          'contact_no', k.contact_no,
          'messenger_link', k.messenger_link,
          'whatsapp', k.whatsapp
        )
        order by k.last_name, k.first_name, k.id
      ), '[]'::jsonb)
      from public.contacts k
      where k.client_id = f.id
    ),
    f.created_at,
    r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_clients(text, text, text, integer, integer, uuid[]) from public, anon;
grant  execute on function public.get_clients(text, text, text, integer, integer, uuid[]) to authenticated;


-- 4. Cleaner / company_cleaners RPCs: accept optional p_company_started_at jsonb map
-- ({ "<company_id>": "<timestamptz>" }). Existing rows keep created_at unless explicitly supplied.
drop function if exists public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date);

create function public.create_and_assign_cleaners(
  p_first_name         text,
  p_last_name          text,
  p_middle_name        text default null,
  p_company_ids        uuid[] default '{}',
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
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

  if p_hours is null then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    v_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  ) as c;

  perform public.set_cleaner_hours(
    v_cleaner_id,
    p_hours,
    coalesce(p_effective_from, current_date),
    p_effective_to
  );

  return v_cleaner_id;
end;
$$;

revoke execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.create_and_assign_cleaners(text, text, text, uuid[], integer, date, date, jsonb) to authenticated;


drop function if exists public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date);

create function public.update_cleaner_and_companies(
  p_cleaner_id         uuid,
  p_first_name         text,
  p_last_name          text,
  p_middle_name        text default null,
  p_company_ids        uuid[] default '{}',
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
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

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  delete from public.company_cleaners
   where cleaner_id = p_cleaner_id
     and company_id <> all (coalesce(p_company_ids, '{}'::uuid[]));

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    p_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(coalesce(p_company_ids, '{}'::uuid[])) as company_id
  ) as c
  on conflict (cleaner_id, company_id) do update
    set created_at = excluded.created_at
    where p_company_started_at is not null
      and (p_company_started_at ? excluded.company_id::text)
      and nullif(trim(coalesce(p_company_started_at ->> excluded.company_id::text, '')), '') is not null;

  if p_hours is not null then
    perform public.set_cleaner_hours(
      p_cleaner_id,
      p_hours,
      coalesce(p_effective_from, current_date),
      p_effective_to
    );
  elsif p_effective_from is not null or p_effective_to is not null then
    raise exception 'Hours are required when an effective period is given' using errcode = '22004';
  elsif not exists (
    select 1 from public.cleaners_hours where cleaner_id = p_cleaner_id
  ) then
    raise exception 'Capacity hours are required' using errcode = '22004';
  end if;
end;
$$;

revoke execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.update_cleaner_and_companies(uuid, text, text, text, uuid[], integer, date, date, jsonb) to authenticated;


drop function if exists public.link_cleaner_companies(uuid, uuid[], integer, date, date);

create function public.link_cleaner_companies(
  p_cleaner_id         uuid,
  p_company_ids        uuid[],
  p_hours              integer default null,
  p_effective_from     date default null,
  p_effective_to       date default null,
  p_company_started_at jsonb default null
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

  if not public.has_permission('company_cleaners', 'create') then
    raise exception 'You do not have permission to link cleaner companies' using errcode = '42501';
  end if;

  if p_hours is not null
     and (not public.has_permission('cleaners_hours', 'create')
          or not public.has_permission('cleaners_hours', 'update')
          or not public.has_permission('cleaners_hours', 'delete')) then
    raise exception 'You do not have permission to change cleaner hours' using errcode = '42501';
  end if;

  if p_company_started_at is not null then
    if jsonb_typeof(p_company_started_at) <> 'object' then
      raise exception 'Company start dates must be a JSON object' using errcode = '22023';
    end if;
    perform public.parse_timestamptz_param(kv.value, 'Started working at date')
      from jsonb_each_text(p_company_started_at) as kv;
  end if;

  -- Lock the parent cleaner row so concurrent hours updates for the same cleaner serialize. This
  -- runs after the explicit permission checks above: RLS hides the row from read-only callers.
  perform 1 from public.cleaners where id = p_cleaner_id for update;
  if not found then
    raise exception 'That cleaner no longer exists' using errcode = '23503';
  end if;

  insert into public.company_cleaners (cleaner_id, company_id, created_at)
  select
    p_cleaner_id,
    c.company_id,
    coalesce(
      public.parse_timestamptz_param(p_company_started_at ->> c.company_id::text, 'Started working at date'),
      now()
    )
  from (
    select distinct company_id
    from unnest(p_company_ids) as company_id
  ) as c
  on conflict (cleaner_id, company_id) do update
    set created_at = excluded.created_at
    where p_company_started_at is not null
      and (p_company_started_at ? excluded.company_id::text)
      and nullif(trim(coalesce(p_company_started_at ->> excluded.company_id::text, '')), '') is not null;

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

revoke execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date, jsonb) from public, anon;
grant  execute on function public.link_cleaner_companies(uuid, uuid[], integer, date, date, jsonb) to authenticated;
```

- **Gate:** `pnpm db:reset`
- **Expect:** Reset succeeds without SQL errors and regenerates `src/types/database.types.ts` with `created_at: string` on `clients` and `company_cleaners`, `created_at: string` on `get_clients` Returns, and `p_company_started_at?: Json` on `create_and_assign_cleaners`, `update_cleaner_and_companies`, and `link_cleaner_companies`.

2. **Add pgTAP tests for `clients.created_at`, `company_cleaners.created_at`, `get_clients`, and cleaner RPCs.**

   - **Edit `supabase/tests/database/clients.test.sql`** (exact find/replace):
     - Find:

```sql
select plan(13);
```

     - Replace:

```sql
select plan(15);
```

     - Find:

```sql
select lives_ok(
  $$insert into public.clients (company_id, name) values ('c0000000-0000-0000-0000-000000000001', 'Second Client')$$,
  'one company can have many clients'
);

select * from finish();
```

     - Replace:

```sql
select lives_ok(
  $$insert into public.clients (company_id, name) values ('c0000000-0000-0000-0000-000000000001', 'Second Client')$$,
  'one company can have many clients'
);

select ok(
  (select created_at is not null from public.clients where name = 'Second Client'),
  'clients.created_at defaults to a non-null timestamp'
);

select throws_ok(
  $$insert into public.clients (company_id, name, created_at) values ('c0000000-0000-0000-0000-000000000001', 'Null Created', null)$$,
  '23502',
  null,
  'clients.created_at cannot be null'
);

select * from finish();
```

- **Edit `supabase/tests/database/company_cleaners.test.sql`** (exact find/replace):
  - Find:

```sql
select plan(14);
```

     - Replace:

```sql
select plan(17);
```

     - Find:

```sql
select throws_ok(
  $$insert into public.company_cleaners (cleaner_id, company_id) values ('c2000000-0000-0000-0000-000000000002', '99999999-9999-9999-9999-999999999999')$$,
  '23503',
  null,
  'company_id must exist in companies'
);

select * from finish();
```

     - Replace:

```sql
select throws_ok(
  $$insert into public.company_cleaners (cleaner_id, company_id) values ('c2000000-0000-0000-0000-000000000002', '99999999-9999-9999-9999-999999999999')$$,
  '23503',
  null,
  'company_id must exist in companies'
);

select ok(
  (select created_at is not null from public.company_cleaners
    where cleaner_id = 'c2000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  'company_cleaners.created_at defaults to a non-null timestamp'
);

select throws_ok(
  $$insert into public.company_cleaners (cleaner_id, company_id, created_at) values ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'company_cleaners.created_at cannot be null'
);

select lives_ok(
  $$insert into public.company_cleaners (cleaner_id, company_id, created_at) values ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '2025-05-10T12:00:00Z')$$,
  'company_cleaners.created_at accepts an explicit started-at timestamp'
);

select * from finish();
```

- **Edit `supabase/tests/database/get_clients.test.sql`** (exact find/replace):
  - Find:

```sql
select plan(9);

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-0000000000c1', 'Gc Co');
insert into public.clients (id, company_id, name) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Alpha'),
  ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Bravo'),
  ('c2000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Charlie');
```

     - Replace:

```sql
select plan(11);

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-0000000000c1', 'Gc Co');
insert into public.clients (id, company_id, name, created_at) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Alpha',   '2026-03-01T10:00:00Z'),
  ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Bravo',   '2026-01-01T10:00:00Z'),
  ('c2000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Charlie', '2026-02-01T10:00:00Z');
```

     - Find:

```sql
select is(
  (select name from public.get_clients('zqxgd', 'name', 'asc', 1, 10, array['c0000000-0000-0000-0000-0000000000c2']::uuid[])),
  'zqxgd Delta',
  'a company filter with another company returns its client'
);

select * from finish();
```

     - Replace:

```sql
select is(
  (select name from public.get_clients('zqxgd', 'name', 'asc', 1, 10, array['c0000000-0000-0000-0000-0000000000c2']::uuid[])),
  'zqxgd Delta',
  'a company filter with another company returns its client'
);

select is(
  (select created_at from public.get_clients('zqxgc bravo', 'name', 'asc', 1, 10)),
  '2026-01-01T10:00:00Z'::timestamptz,
  'get_clients returns each client created_at timestamp'
);

select is(
  (select array_agg(name order by ord) from (
     select name, row_number() over () as ord from public.get_clients('zqxgc', 'created_at', 'desc', 1, 10)
   ) s),
  array['zqxgc Alpha', 'zqxgc Charlie', 'zqxgc Bravo'],
  'sorting by created_at descending orders newest clients first'
);

select * from finish();
```

- **Edit `supabase/tests/database/create_and_assign_cleaners.test.sql`** (exact find/replace):
  - Find:

```sql
select plan(9);
```

     - Replace:

```sql
select plan(12);
```

     - Find:

```sql
select is(
  (select count(*) from public.cleaners where first_name = 'NoHours'),
  0::bigint,
  'omitting p_hours saves no cleaner'
);

select * from finish();
```

     - Replace:

```sql
select is(
  (select count(*) from public.cleaners where first_name = 'NoHours'),
  0::bigint,
  'omitting p_hours saves no cleaner'
);

-- Explicit started-working-at timestamp is saved on company_cleaners, and invalid timestamps roll back.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.create_and_assign_cleaners('Dated', 'Cleaner', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      40, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2025-04-15T19:00:00Z"}'::jsonb)$$,
  'create_and_assign_cleaners accepts p_company_started_at'
);
select throws_ok(
  $$select public.create_and_assign_cleaners('BadDate', 'Cleaner', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      40, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "not-a-date"}'::jsonb)$$,
  '22023',
  null,
  'invalid p_company_started_at timestamp is rejected'
);
reset role;

select is(
  (select cc.created_at from public.company_cleaners cc
     join public.cleaners c on c.id = cc.cleaner_id
    where c.first_name = 'Dated'),
  '2025-04-15T19:00:00Z'::timestamptz,
  'company_cleaners.created_at stores the supplied started-at timestamp'
);

select * from finish();
```

- **Edit `supabase/tests/database/update_cleaner_and_companies.test.sql`** (exact find/replace):
  - Find:

```sql
select plan(11);
```

     - Replace:

```sql
select plan(15);
```

     - Find:

```sql
insert into public.company_cleaners (cleaner_id, company_id) values
  ('c3000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
```

     - Replace:

```sql
insert into public.company_cleaners (cleaner_id, company_id, created_at) values
  ('c3000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '2025-01-10T12:00:00Z');
```

     - Find:

```sql
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000002', 'Legacy', 'Updated', null, '{}'::uuid[], 32)$$,
  'updating a cleaner without capacity hours succeeds once p_hours is provided'
);
reset role;

select * from finish();
```

     - Replace:

```sql
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000002', 'Legacy', 'Updated', null, '{}'::uuid[], 32)$$,
  'updating a cleaner without capacity hours succeeds once p_hours is provided'
);

-- Updating without p_company_started_at keeps an existing link's created_at; supplying it updates it.
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Edited', 'Cleaner', 'M',
      array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[],
      null, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2024-06-01T12:00:00Z"}'::jsonb)$$,
  'update_cleaner_and_companies adds a link with started-at date and preserves/updates existing ones'
);
reset role;

select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c3000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2024-06-01T12:00:00Z'::timestamptz,
  'explicit started-at timestamp updates the company_cleaners row'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Edited', 'Cleaner', 'M',
      array['c0000000-0000-0000-0000-000000000001']::uuid[])$$,
  'updating without p_company_started_at succeeds'
);
reset role;

select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c3000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2024-06-01T12:00:00Z'::timestamptz,
  'omitting p_company_started_at preserves the existing created_at'
);

select * from finish();
```

- **Edit `supabase/tests/database/cleaners_hours.test.sql`** (exact find/replace):
  - Find:

```sql
select plan(36);
```

     - Replace:

```sql
select plan(38);
```

     - Find:

```sql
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
```

     - Replace:

```sql
select throws_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000001',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      null, '2026-08-01', null)$$,
  '22004',
  null,
  'link_cleaner_companies rejects an effective date when hours are omitted'
);
select lives_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000002',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      null, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2025-07-01T12:00:00Z"}'::jsonb)$$,
  'link_cleaner_companies accepts p_company_started_at'
);
select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c2000000-0000-0000-0000-000000000002'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2025-07-01T12:00:00Z'::timestamptz,
  'link_cleaner_companies stores the supplied started-at timestamp'
);
reset role;
```

- **Gate:** `pnpm test:db`
- **Expect:** All pgTAP tests pass (including `clients.test.sql`, `company_cleaners.test.sql`, `get_clients.test.sql`, `create_and_assign_cleaners.test.sql`, `update_cleaner_and_companies.test.sql`, `cleaners_hours.test.sql`, `rbac.test.sql`, and `seed.test.sql`) with zero failures.

---

### Phase 2: Seed data (T3C-S130)

3. **Populate realistic staggered `created_at` dates in `supabase/seeds/08_clients.sql` and `supabase/seeds/11_company_cleaners.sql`, and add `supabase/tests/database/seed_created_at.test.sql`.**

   - **Edit `supabase/seeds/08_clients.sql`**:
     - Find:

```sql
insert into public.clients (id, company_id, name)
select v.id::uuid, co.id, v.name
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie'),
  ('d0000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Harbour Build Pty Ltd'),
  ('e1000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Parker Bexley'),
  ('e1000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Drew Stanhope'),
  ('e1000000-0000-0000-0000-000000000003', 'The Tidy Team', 'Jules Eastwood'),
  ('e1000000-0000-0000-0000-000000000004', 'The Tidy Team', 'Quinn Hartwell'),
  ('e1000000-0000-0000-0000-000000000007', 'Maids in Pink', 'Wren Whitcombe'),
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP', 'Quinn Carver'),
  ('e1000000-0000-0000-0000-000000000052', 'The Tidy Team', 'Eden Pemberton'),
  ('e1000000-0000-0000-0000-000000000124', 'The Tidy Team', 'Uma Hadley')
) as v(id, company, name)
join public.companies co on co.name = v.company
on conflict (id) do nothing;
```

     - Replace:

```sql
insert into public.clients (id, company_id, name, created_at)
select v.id::uuid, co.id, v.name, v.created_at::timestamp at time zone 'America/Edmonton'
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie',            '2026-02-08 10:00'),
  ('d0000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Harbour Build Pty Ltd', '2026-04-17 15:45'),
  ('e1000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Parker Bexley',         '2026-10-19 10:40'),
  ('e1000000-0000-0000-0000-000000000002', 'The Tidy Team', 'Drew Stanhope',         '2026-11-11 11:25'),
  ('e1000000-0000-0000-0000-000000000003', 'The Tidy Team', 'Jules Eastwood',        '2026-12-02 14:50'),
  ('e1000000-0000-0000-0000-000000000004', 'The Tidy Team', 'Quinn Hartwell',        '2026-01-12 11:00'),
  ('e1000000-0000-0000-0000-000000000007', 'Maids in Pink', 'Wren Whitcombe',        '2026-06-03 09:20'),
  ('e1000000-0000-0000-0000-000000000018', 'The Tidy Team', 'Marlow Fenwick',        '2025-11-20 14:15'),
  ('e1000000-0000-0000-0000-000000000043', 'Diamond MIP',   'Quinn Carver',          '2026-07-22 13:10'),
  ('e1000000-0000-0000-0000-000000000052', 'The Tidy Team', 'Eden Pemberton',        '2026-09-04 16:05'),
  ('e1000000-0000-0000-0000-000000000124', 'The Tidy Team', 'Uma Hadley',            '2025-10-14 09:30')
) as v(id, company, name, created_at)
join public.companies co on co.name = v.company
on conflict (id) do nothing;
```

- **Edit `supabase/seeds/11_company_cleaners.sql`**:
  - Find:

```sql
insert into public.company_cleaners (cleaner_id, company_id)
select c.id, co.id
from (values
  ('Aimee', 'Calloway'),
  ('Jen', 'Ashdown'),
  ('Joy', 'Lindqvist'),
  ('Leigha', 'Fairweather'),
  ('Lynn', 'Orchard'),
  ('Nilda', 'Sorrento'),
  ('Nosh', 'Maddox'),
  ('Ruth', 'Penhallow'),
  ('Samira', 'Hollis'),
  ('Sheng', 'Whitlock')
) as v(first_name, last_name)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.companies co on co.name = 'The Tidy Team'
on conflict (cleaner_id, company_id) do nothing;
```

     - Replace:

```sql
insert into public.company_cleaners (cleaner_id, company_id, created_at)
select c.id, co.id, v.started_at::timestamp at time zone 'America/Edmonton'
from (values
  ('Aimee',  'Calloway',    '2024-06-03 12:00'),
  ('Jen',    'Ashdown',     '2026-05-18 12:00'),
  ('Joy',    'Lindqvist',   '2025-04-07 12:00'),
  ('Leigha', 'Fairweather', '2024-09-16 12:00'),
  ('Lynn',   'Orchard',     '2025-07-14 12:00'),
  ('Nilda',  'Sorrento',    '2025-01-20 12:00'),
  ('Nosh',   'Maddox',      '2025-10-06 12:00'),
  ('Ruth',   'Penhallow',   '2026-01-19 12:00'),
  ('Samira', 'Hollis',      '2026-03-23 12:00'),
  ('Sheng',  'Whitlock',    '2026-08-10 12:00')
) as v(first_name, last_name, started_at)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.companies co on co.name = 'The Tidy Team'
on conflict (cleaner_id, company_id) do nothing;
```

- **Create `supabase/tests/database/seed_created_at.test.sql`** (full file):

```sql
-- pgTAP: seeded clients and company_cleaners have realistic staggered created_at dates (T3C-S130).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(distinct created_at) from public.clients),
  11::bigint,
  'all 11 seeded clients have distinct created_at timestamps'
);

select is(
  (select count(*) from public.clients c
    where exists (
      select 1 from public.cleaning_jobs j
       where j.client_id = c.id
         and c.created_at >= j.schedule
    )),
  0::bigint,
  'every seeded client was created before its cleaning jobs'
);

select is(
  (select count(distinct created_at) from public.company_cleaners),
  10::bigint,
  'all 10 seeded company_cleaners links have distinct started-working-at timestamps'
);

select ok(
  (select min(created_at) < '2025-01-01'::timestamptz
      and max(created_at) < '2026-09-01'::timestamptz
     from public.company_cleaners),
  'seeded company_cleaners start dates span 2024 to August 2026 before demo jobs'
);

-- Re-running the seed inserts creates no duplicates.
insert into public.clients (id, company_id, name, created_at)
select v.id::uuid, co.id, v.name, v.created_at::timestamp at time zone 'America/Edmonton'
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie', '2026-02-08 10:00')
) as v(id, company, name, created_at)
join public.companies co on co.name = v.company
on conflict (id) do nothing;

insert into public.company_cleaners (cleaner_id, company_id, created_at)
select c.id, co.id, '2024-06-03 12:00'::timestamp at time zone 'America/Edmonton'
from public.cleaners c
join public.companies co on co.name = 'The Tidy Team'
where c.first_name = 'Aimee' and c.last_name = 'Calloway'
on conflict (cleaner_id, company_id) do nothing;

select is(
  (select count(*) from public.clients),
  11::bigint,
  're-seeding clients creates no duplicates'
);

select is(
  (select count(*) from public.company_cleaners),
  10::bigint,
  're-seeding company_cleaners creates no duplicates'
);

select * from finish();
rollback;
```

- **Gate:** `pnpm db:reset && pnpm test:db`
- **Expect:** Local database resets with the updated seeds and all pgTAP tests (including `seed_created_at.test.sql`) pass with zero failures.

---

### Phase 3: Shared date formatting, Clients UI, and Client tests (T3C-F129)

4. **Add `formatDate` to `src/shared/time-zone/timeZone.ts` and test it in `src/shared/time-zone/timeZone.test.ts`.**

   - **Edit `src/shared/time-zone/timeZone.ts`**:
     - Find:

```ts
/** Formats a timestamptz string as YYYY-MM-DD in the given IANA zone. */
export function scheduleIsoDate(schedule: string, timeZone: string): string {
```

     - Replace:

```ts
/** Formats a timestamptz string as a calendar date (e.g. "Dec 1, 2026") in the given IANA zone. */
export function formatDate(timestamp: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp))
}

/** Formats a timestamptz string as YYYY-MM-DD in the given IANA zone. */
export function scheduleIsoDate(schedule: string, timeZone: string): string {
```

- **Edit `src/shared/time-zone/timeZone.test.ts`**:
  - Find:

```ts
import {
  DEFAULT_TIME_ZONE,
  deviceTimeZone,
  formatSchedule,
  listTimeZones,
  scheduleIsoDate,
} from '@/shared/time-zone/timeZone'
```

     - Replace:

```ts
import {
  DEFAULT_TIME_ZONE,
  deviceTimeZone,
  formatDate,
  formatSchedule,
  listTimeZones,
  scheduleIsoDate,
} from '@/shared/time-zone/timeZone'
```

     - Find:

```ts
describe('scheduleIsoDate', () => {
```

     - Replace:

```ts
describe('formatDate', () => {
  it('formats a timestamptz as a calendar date in the target time zone', () => {
    expect(formatDate('2026-12-01T03:00:00+00:00', 'America/Edmonton')).toBe('Nov 30, 2026')
    expect(formatDate('2026-12-01T03:00:00+00:00', 'UTC')).toBe('Dec 1, 2026')
  })
})

describe('scheduleIsoDate', () => {
```

5. **Update Clients query, URL serialization, `fetchClients`, `fetchClient`, `ClientList`, `ClientShow`, and `ClientEdit`.**

   - **Edit `src/features/clients/utils/clientQuery.ts`**:
     - Find:

```ts
export type ClientSortKey = 'name' | 'company'
```

     - Replace:

```ts
export type ClientSortKey = 'name' | 'company' | 'created_at'
```

- **Edit `src/features/clients/utils/clientUrlQuery.ts`**:
  - Find:

```ts
const SORT_KEYS: readonly ClientSortKey[] = ['name', 'company']
```

     - Replace:

```ts
const SORT_KEYS: readonly ClientSortKey[] = ['name', 'company', 'created_at']
```

- **Edit `src/features/clients/utils/clientUrlQuery.test.ts`**:
  - Find:

```ts
  it('round-trips a full query', () => {
```

     - Replace:

```ts
  it('reads created_at as a sort column', () => {
    expect(parseClientQuery(new URLSearchParams('sort=created_at&dir=desc'))).toEqual({
      ...DEFAULT_CLIENT_QUERY,
      sortBy: 'created_at',
      sortDir: 'desc',
    })
  })

  it('round-trips a full query', () => {
```

- **Edit `src/features/clients/api/fetchClients.ts`**:
  - Find:

```ts
interface ClientPageRow {
  id: string
  name: string
  company_id: string
  company_name: string
  company_color: string
  preferred_cleaners: ClientListRow['preferred_cleaners']
  contacts: ClientListRow['contacts']
  total_count: number
}
```

     - Replace:

```ts
interface ClientPageRow {
  id: string
  name: string
  company_id: string
  company_name: string
  company_color: string
  preferred_cleaners: ClientListRow['preferred_cleaners']
  contacts: ClientListRow['contacts']
  created_at: string
  total_count: number
}
```

     - Find:

```ts
const rows: ClientListRow[] = pageRows.map((row) => ({
  id: row.id,
  name: row.name,
  company_id: row.company_id,
  companies: { name: row.company_name, color_motif: row.company_color },
  preferred_cleaners: row.preferred_cleaners,
  contacts: row.contacts,
}))
```

     - Replace:

```ts
const rows: ClientListRow[] = pageRows.map((row) => ({
  id: row.id,
  name: row.name,
  company_id: row.company_id,
  created_at: row.created_at,
  companies: { name: row.company_name, color_motif: row.company_color },
  preferred_cleaners: row.preferred_cleaners,
  contacts: row.contacts,
}))
```

- **Edit `src/features/clients/api/fetchClients.test.ts`**:
  - Find:

```ts
  contacts: [
    {
      id: 'k1',
      first_name: 'Amy',
      last_name: 'Adams',
      contact_no: '0400',
      messenger_link: null,
      whatsapp: null,
    },
  ],
  total_count: 42,
```

     - Replace:

```ts
  contacts: [
    {
      id: 'k1',
      first_name: 'Amy',
      last_name: 'Adams',
      contact_no: '0400',
      messenger_link: null,
      whatsapp: null,
    },
  ],
  created_at: '2026-11-01T10:00:00+00:00',
  total_count: 42,
```

     - Find:

```ts
      {
        id: 'c1',
        name: 'Xavier Ashby',
        company_id: 'co1',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
        preferred_cleaners: [],
        contacts: pageRow.contacts,
      },
```

     - Replace:

```ts
      {
        id: 'c1',
        name: 'Xavier Ashby',
        company_id: 'co1',
        created_at: '2026-11-01T10:00:00+00:00',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
        preferred_cleaners: [],
        contacts: pageRow.contacts,
      },
```

- **Edit `src/features/clients/api/fetchClient.ts`**:
  - Find:

```ts
const CLIENT_SELECT =
  'id, name, company_id, companies(id, name, color_motif), ' +
  'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
  'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)'

export type ClientDetail = Pick<Client, 'id' | 'name' | 'company_id'> & {
```

     - Replace:

```ts
const CLIENT_SELECT =
  'id, name, company_id, created_at, companies(id, name, color_motif), ' +
  'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
  'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)'

export type ClientDetail = Pick<Client, 'id' | 'name' | 'company_id' | 'created_at'> & {
```

- **Edit `src/features/clients/api/fetchClient.test.ts`**:
  - Find:

```ts
const row = { id: 'c1', name: 'Xavier Ashby', company_id: 'co1' }
const { client, from, select, eq } = clientReturning({ data: row, error: null })
await expect(fetchClient(client, 'c1')).resolves.toEqual(row)
expect(from).toHaveBeenCalledWith('clients')
expect(select).toHaveBeenCalledWith(
  'id, name, company_id, companies(id, name, color_motif), ' +
    'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
    'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
)
```

     - Replace:

```ts
const row = {
  id: 'c1',
  name: 'Xavier Ashby',
  company_id: 'co1',
  created_at: '2026-11-01T10:00:00+00:00',
}
const { client, from, select, eq } = clientReturning({ data: row, error: null })
await expect(fetchClient(client, 'c1')).resolves.toEqual(row)
expect(from).toHaveBeenCalledWith('clients')
expect(select).toHaveBeenCalledWith(
  'id, name, company_id, created_at, companies(id, name, color_motif), ' +
    'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
    'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
)
```

- **Edit `src/features/clients/pages/ClientList.tsx`**:
  - Find:

```ts
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
```

     - Replace:

```ts
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

     - Find:

```ts
function isSortKey(key: unknown): key is ClientSortKey {
  return key === 'name' || key === 'company'
}
```

     - Replace:

```ts
function isSortKey(key: unknown): key is ClientSortKey {
  return key === 'name' || key === 'company' || key === 'created_at'
}
```

     - Find:

```ts
export function ClientList() {
  const invoiceModal = useClientInvoiceModal()
```

     - Replace:

```ts
export function ClientList() {
  const { timeZone } = usePreferredTimeZone()
  const invoiceModal = useClientInvoiceModal()
```

     - Find:

```tsx
            <Table.Column<ClientListRow>
              key="preferred_cleaners"
              title="Preferred cleaners"
              render={(_, record) => (
                <PreferredCleanerTags
                  vertical
                  cleaners={record.preferred_cleaners.flatMap((link) =>
                    link.cleaners ? [link.cleaners] : [],
                  )}
                />
              )}
            />
            <Table.Column<ClientListRow>
              key="actions"
```

     - Replace:

```tsx
            <Table.Column<ClientListRow>
              key="preferred_cleaners"
              title="Preferred cleaners"
              render={(_, record) => (
                <PreferredCleanerTags
                  vertical
                  cleaners={record.preferred_cleaners.flatMap((link) =>
                    link.cleaners ? [link.cleaners] : [],
                  )}
                />
              )}
            />
            <Table.Column<ClientListRow>
              key="created_at"
              dataIndex="created_at"
              title="Created"
              sorter
              sortOrder={sortOrderFor('created_at')}
              render={(value: string) => (
                <span title={formatSchedule(value, timeZone)}>{formatDate(value, timeZone)}</span>
              )}
            />
            <Table.Column<ClientListRow>
              key="actions"
```

- **Edit `src/features/clients/pages/ClientShow.tsx`**:
  - Find:

```ts
import { formatSchedule } from '@/shared/time-zone/timeZone'
```

     - Replace:

```ts
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
```

     - Find:

```tsx
                      <Descriptions.Item label="Preferred cleaners">
                        <PreferredCleanerTags cleaners={preferredCleaners} />
                      </Descriptions.Item>
                    </Descriptions>
```

     - Replace:

```tsx
                      <Descriptions.Item label="Preferred cleaners">
                        <PreferredCleanerTags cleaners={preferredCleaners} />
                      </Descriptions.Item>
                      <Descriptions.Item label="Created">
                        <span title={formatSchedule(client.created_at, timeZone)}>
                          {formatDate(client.created_at, timeZone)}
                        </span>
                      </Descriptions.Item>
                    </Descriptions>
```

- **Edit `src/features/clients/pages/ClientShow.test.tsx`**:
  - Find:

```ts
const CLIENT: ClientDetail = {
  id: CLIENT_ID,
  name: 'Xavier Ashby',
  company_id: CO_ID,
  companies: { id: CO_ID, name: 'The Tidy Team', color_motif: 'red' },
```

     - Replace:

```ts
const CLIENT: ClientDetail = {
  id: CLIENT_ID,
  name: 'Xavier Ashby',
  company_id: CO_ID,
  created_at: '2026-11-01T10:00:00+00:00',
  companies: { id: CO_ID, name: 'The Tidy Team', color_motif: 'red' },
```

     - Find:

```ts
expect(screen.getByRole('heading', { name: 'Xavier Ashby' })).toBeInTheDocument()
expect(screen.getAllByText('The Tidy Team').length).toBeGreaterThan(0)
expect(screen.getAllByText('Amy Brown').length).toBeGreaterThan(0)
```

     - Replace:

```ts
expect(screen.getByRole('heading', { name: 'Xavier Ashby' })).toBeInTheDocument()
expect(screen.getAllByText('The Tidy Team').length).toBeGreaterThan(0)
expect(screen.getAllByText('Amy Brown').length).toBeGreaterThan(0)
expect(screen.getByText('Created')).toBeInTheDocument()
expect(screen.getByText('Nov 1, 2026')).toBeInTheDocument()
```

- **Edit `src/features/clients/pages/ClientList.test.tsx`**:
  - Find:

```ts
const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
```

     - Replace:

```ts
const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    created_at: '2026-11-01T10:00:00+00:00',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
```

     - Find:

```ts
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Maids in Pink', color_motif: 'magenta' },
```

     - Replace:

```ts
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    created_at: '2026-12-05T14:30:00+00:00',
    companies: { name: 'Maids in Pink', color_motif: 'magenta' },
```

     - Find:

```ts
it('sorts by company when its header is clicked, and writes the sort into the URL', async () => {
  renderAt('/clients')
  await userEvent.click(screen.getByRole('columnheader', { name: /Company/ }))
  expect(location()).toBe('?sort=company')
})
```

     - Replace:

```ts
it('sorts by company when its header is clicked, and writes the sort into the URL', async () => {
  renderAt('/clients')
  await userEvent.click(screen.getByRole('columnheader', { name: /Company/ }))
  expect(location()).toBe('?sort=company')
})

it('shows the Created column and sorts by it when clicked', async () => {
  renderAt('/clients')
  expect(screen.getByRole('columnheader', { name: /Created/ })).toBeInTheDocument()
  const first = screen.getByRole('row', { name: /Xavier Ashby/ })
  expect(within(first).getByText('Nov 1, 2026')).toBeInTheDocument()
  const second = screen.getByRole('row', { name: /Yara Bexley/ })
  expect(within(second).getByText('Dec 5, 2026')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('columnheader', { name: /Created/ }))
  expect(location()).toBe('?sort=created_at')
})
```

- **Edit `src/features/clients/pages/ClientEdit.tsx`**:
  - Find:

```tsx
import { Col, Form, Input, Row, Select, message } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { saveClient } from '@/features/clients/api/saveClient'
import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
import { useClientPreferredCleanerIds } from '@/features/clients/hooks/useClientPreferredCleanerIds'
import { clientListKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'
import type { Client, Company } from '@/types/db'
```

     - Replace:

```tsx
import { Col, Form, Input, Row, Select, Typography, message } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { saveClient } from '@/features/clients/api/saveClient'
import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
import { useClientPreferredCleanerIds } from '@/features/clients/hooks/useClientPreferredCleanerIds'
import { clientListKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Client, Company } from '@/types/db'
```

     - Find:

```tsx
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, form } = useForm<Client, HttpError, ClientFormValues>({
```

     - Replace:

```tsx
  const { timeZone } = usePreferredTimeZone()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, form } = useForm<Client, HttpError, ClientFormValues>({
```

     - Find:

```tsx
            </Form.Item>
          </Col>
        </Row>
      </Form>
```

     - Replace:

```tsx
            </Form.Item>
          </Col>
        </Row>
        {query?.data?.data?.created_at ? (
          <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
            Created{' '}
            <span title={formatSchedule(query.data.data.created_at, timeZone)}>
              {formatDate(query.data.data.created_at, timeZone)}
            </span>
          </Typography.Text>
        ) : null}
      </Form>
```

- **Create `src/features/clients/pages/ClientEdit.test.tsx`** (full file):

```tsx
import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientEdit } from '@/features/clients/pages/ClientEdit'

const saveClient = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()

const clientRecord = {
  id: 'c1',
  name: 'Xavier Ashby',
  company_id: 'co1',
  created_at: '2026-11-01T10:00:00+00:00',
}

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/features/clients/api/saveClient', () => ({
  saveClient: (...args: unknown[]) => saveClient(...args) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientPreferredCleanerIds', () => ({
  useClientPreferredCleanerIds: () => ({ ids: [], cleaners: [], isLoaded: true }),
}))
vi.mock('@/features/clients/components/ClientContactsSection', () => ({
  ClientContactsSection: () => null,
}))
vi.mock('@/features/clients/components/ClientPropertiesSection', () => ({
  ClientPropertiesSection: () => null,
}))
vi.mock('@/features/clients/components/PreferredCleanerSelect', () => ({
  PreferredCleanerSelect: () => <div />,
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      form,
      formProps: { form, initialValues: clientRecord },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false, data: { data: clientRecord } },
    }
  }
  function Edit({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return {
    Edit,
    useForm,
    useSelect: () => ({ selectProps: { options: [{ label: 'The Tidy Team', value: 'co1' }] } }),
  }
})
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: 'c1' }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  saveClient.mockResolvedValue('c1')
})

describe('ClientEdit', () => {
  it('shows the read-only Created date for the client', () => {
    render(<ClientEdit />)
    expect(screen.getByText(/Created/)).toBeInTheDocument()
    expect(screen.getByText('Nov 1, 2026')).toBeInTheDocument()
  })
})
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/time-zone/ src/features/clients/`
- **Expect:** All tests in `src/shared/time-zone/` and `src/features/clients/` pass without needing `.env.local`.

---

### Phase 4: Cleaners helpers, API, UI, and tests (T3C-F129)

6. **Create `src/features/cleaners/utils/companyStartDates.ts` and `src/features/cleaners/utils/companyStartDates.test.ts`.**

   - **Create `src/features/cleaners/utils/companyStartDates.ts`** (full file):

```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { scheduleIsoDate } from '@/shared/time-zone/timeZone'

dayjs.extend(utc)
dayjs.extend(timezone)

/**
 * Converts a picked calendar day to an ISO timestamp at 12:00 PM in `timeZone`, so the calendar
 * date stays stable across nearby time zones when stored in `company_cleaners.created_at`.
 */
export function startedAtToIso(day: Dayjs, timeZone: string): string {
  return dayjs.tz(`${day.format('YYYY-MM-DD')} 12:00:00`, timeZone).toISOString()
}

/**
 * Builds the `p_company_started_at` map for cleaner RPCs. On edit, links whose YYYY-MM-DD date
 * matches `initialIsoDates` are omitted so the database keeps their original timestamp untouched.
 */
export function buildCompanyStartedAtPayload(params: {
  companyIds: readonly string[]
  pickedDates?: Record<string, Dayjs | null | undefined>
  initialIsoDates?: Record<string, string>
  timeZone: string
}): Record<string, string> | undefined {
  const { companyIds, pickedDates, initialIsoDates, timeZone } = params
  const result: Record<string, string> = {}
  for (const companyId of companyIds) {
    const picked = pickedDates?.[companyId]
    if (!picked || !picked.isValid()) continue
    const pickedYmd = picked.format('YYYY-MM-DD')
    if (initialIsoDates?.[companyId] === pickedYmd) continue
    result[companyId] = startedAtToIso(picked, timeZone)
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/** Extracts initial DatePicker values and YYYY-MM-DD baselines from saved `company_cleaners` rows. */
export function toInitialCompanyStartedAt(
  links: readonly { company_id: string; created_at: string }[],
  timeZone: string,
): { formDates: Record<string, Dayjs>; isoDates: Record<string, string> } {
  const formDates: Record<string, Dayjs> = {}
  const isoDates: Record<string, string> = {}
  for (const link of links) {
    const isoDate = scheduleIsoDate(link.created_at, timeZone)
    isoDates[link.company_id] = isoDate
    formDates[link.company_id] = dayjs(isoDate)
  }
  return { formDates, isoDates }
}
```

- **Create `src/features/cleaners/utils/companyStartDates.test.ts`** (full file):

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  buildCompanyStartedAtPayload,
  startedAtToIso,
  toInitialCompanyStartedAt,
} from '@/features/cleaners/utils/companyStartDates'

describe('startedAtToIso', () => {
  it('converts a calendar day to noon in the preferred time zone', () => {
    expect(startedAtToIso(dayjs('2026-01-15'), 'America/Edmonton')).toBe('2026-01-15T19:00:00.000Z')
    expect(startedAtToIso(dayjs('2026-07-15'), 'America/Edmonton')).toBe('2026-07-15T18:00:00.000Z')
  })
})

describe('buildCompanyStartedAtPayload', () => {
  it('serializes picked dates for selected companies', () => {
    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1', 'co2'],
        pickedDates: {
          co1: dayjs('2026-01-15'),
          co2: dayjs('2026-02-20'),
          co3: dayjs('2026-03-01'),
        },
        timeZone: 'America/Edmonton',
      }),
    ).toEqual({
      co1: '2026-01-15T19:00:00.000Z',
      co2: '2026-02-20T19:00:00.000Z',
    })
  })

  it('omits unchanged existing links and returns undefined when nothing changed', () => {
    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1'],
        pickedDates: { co1: dayjs('2026-01-15') },
        initialIsoDates: { co1: '2026-01-15' },
        timeZone: 'America/Edmonton',
      }),
    ).toBeUndefined()

    expect(
      buildCompanyStartedAtPayload({
        companyIds: ['co1', 'co2'],
        pickedDates: {
          co1: dayjs('2026-01-15'),
          co2: dayjs('2025-12-01'),
        },
        initialIsoDates: { co1: '2026-01-15' },
        timeZone: 'America/Edmonton',
      }),
    ).toEqual({
      co2: '2025-12-01T19:00:00.000Z',
    })
  })
})

describe('toInitialCompanyStartedAt', () => {
  it('maps saved timestamps into form Dayjs values and YYYY-MM-DD baselines in timeZone', () => {
    const result = toInitialCompanyStartedAt(
      [{ company_id: 'co1', created_at: '2026-01-15T03:00:00+00:00' }],
      'America/Edmonton',
    )
    expect(result.isoDates).toEqual({ co1: '2026-01-14' })
    expect(result.formDates.co1?.format('YYYY-MM-DD')).toBe('2026-01-14')
  })
})
```

7. **Update cleaner API types, RPC callers, and API unit tests.**

   - **Edit `src/features/cleaners/api/types.ts`**:
     - Find:

```ts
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

     - Replace:

```ts
export interface NewCleanerInput extends CapacityHoursInput {
  first_name: string
  last_name: string
  middle_name?: string | null
  company_ids: string[]
  company_started_at?: Record<string, string>
}

export interface CleanerUpdateInput extends NewCleanerInput {
  id: string
}

export interface LinkCleanerCompaniesInput extends CapacityHoursInput {
  cleanerId: string
  companyIds: string[]
  companyStartedAt?: Record<string, string>
}
```

- **Edit `src/features/cleaners/api/createCleanerWithCompanies.ts`**:
  - Find:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
```

     - Replace:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
    p_company_started_at: input.company_started_at ?? undefined,
  })
```

- **Edit `src/features/cleaners/api/createCleanerWithCompanies.test.ts`**:
  - Find:

```ts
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
```

     - Replace:

```ts
      company_ids: ['co1'],
      company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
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
      p_company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
    })
```

- **Edit `src/features/cleaners/api/updateCleanerWithCompanies.ts`**:
  - Find:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
```

     - Replace:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
    p_company_started_at: input.company_started_at ?? undefined,
  })
```

- **Edit `src/features/cleaners/api/updateCleanerWithCompanies.test.ts`**:
  - Find:

```ts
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
```

     - Replace:

```ts
      company_ids: ['co1'],
      company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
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
      p_company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
    })
```

- **Edit `src/features/cleaners/api/linkCleanerCompanies.ts`**:
  - Find:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
  })
```

     - Replace:

```ts
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
    p_company_started_at: input.companyStartedAt ?? undefined,
  })
```

- **Edit `src/features/cleaners/api/linkCleanerCompanies.test.ts`**:
  - Find:

```ts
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
```

     - Replace:

```ts
await linkCleanerCompanies(client as unknown as AppSupabaseClient, {
  cleanerId: 'k1',
  companyIds: ['co1', 'co2'],
  companyStartedAt: { co1: '2026-01-15T19:00:00.000Z' },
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
  p_company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
})
```

8. **Create shared `src/features/cleaners/components/CompanyLinksFields.tsx`.**

   - **Create `src/features/cleaners/components/CompanyLinksFields.tsx`** (full file):

```tsx
import { useMemo } from 'react'
import { DatePicker, Flex, Form, Select, type SelectProps } from 'antd'
import dayjs from 'dayjs'

interface Props {
  companySelectProps: SelectProps
  todayIso: string
  required?: boolean
}

/**
 * Shared Companies multi-select and per-company "Started working at" DatePickers (stored on
 * `company_cleaners.created_at`). Newly selected companies default to `todayIso`.
 */
export function CompanyLinksFields({ companySelectProps, todayIso, required = false }: Props) {
  const form = Form.useFormInstance()
  const companyIds = (Form.useWatch('company_ids', form) as string[] | undefined) ?? []

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const option of companySelectProps.options ?? []) {
      if (option && typeof option === 'object' && 'value' in option && option.value !== undefined) {
        const value = String(option.value)
        const label =
          typeof option.label === 'string'
            ? option.label
            : typeof option.label === 'number'
              ? String(option.label)
              : 'Company'
        map.set(value, label)
      }
    }
    return map
  }, [companySelectProps.options])

  return (
    <>
      <Form.Item
        label="Companies"
        name="company_ids"
        rules={required ? [{ required: true, message: 'Choose at least one company' }] : undefined}
      >
        <Select
          {...companySelectProps}
          mode="multiple"
          placeholder={required ? 'Companies' : 'Optional'}
          onSelect={(companyId: string) => {
            if (!form.getFieldValue(['company_started_at', companyId])) {
              form.setFieldValue(['company_started_at', companyId], dayjs(todayIso))
            }
          }}
          onDeselect={(companyId: string) => {
            form.setFieldValue(['company_started_at', companyId], undefined)
          }}
        />
      </Form.Item>
      {companyIds.length > 0 && (
        <Flex vertical gap={4} style={{ marginBottom: 16 }}>
          {companyIds.map((companyId) => {
            const companyName = companyNameById.get(companyId) ?? 'Company'
            return (
              <Form.Item
                key={companyId}
                label={`${companyName} started working at`}
                name={['company_started_at', companyId]}
                initialValue={dayjs(todayIso)}
                rules={[
                  { required: true, message: 'Pick when this cleaner started with the company' },
                ]}
                style={{ marginBottom: 8 }}
              >
                <DatePicker allowClear={false} style={{ width: '100%' }} />
              </Form.Item>
            )
          })}
        </Flex>
      )}
    </>
  )
}
```

9. **Update `CleanerList`, `CleanerCreate`, `CleanerEdit`, `CompanyCleanerCreate`, and all cleaner tests.**

   - **Edit `src/features/cleaners/pages/CleanerList.tsx`**:
     - Find:

```tsx
import { App, Button, Select, Space, Table, Typography } from 'antd'
```

     - Replace:

```tsx
import { App, Button, Flex, Select, Space, Table, Typography } from 'antd'
```

     - Find:

```tsx
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

     - Replace:

```tsx
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

     - Find:

```tsx
      select:
        '*, company_cleaners(id, company_id, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
```

     - Replace:

```tsx
      select:
        '*, company_cleaners(id, company_id, created_at, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
```

     - Find:

```tsx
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
```

     - Replace:

```tsx
return (
  <Flex vertical gap={4}>
    {record.company_cleaners.map((link) => (
      <Flex key={link.id} align="center" gap={6} wrap>
        <CompanyTag
          company={link.companies}
          closable
          onClose={(event) => {
            event.preventDefault()
            confirmRemove(link, name)
          }}
        />
        <Typography.Text
          type="secondary"
          style={{ fontSize: 12 }}
          title={formatSchedule(link.created_at, timeZone)}
        >
          Started {formatDate(link.created_at, timeZone)}
        </Typography.Text>
      </Flex>
    ))}
  </Flex>
)
```

- **Edit `src/features/cleaners/pages/CleanerCreate.tsx`**:
  - Find:

```tsx
import { App, Col, Divider, Form, Input, Row, Select } from 'antd'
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
```

     - Replace:

```tsx
import { App, Col, Divider, Form, Input, Row } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { buildCompanyStartedAtPayload } from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
  company_started_at?: Record<string, Dayjs | null>
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}
```

     - Find:

```tsx
const { timeZone } = usePreferredTimeZone()
// Static message.error does not render under React 19 (see CleanerList for the same fix).
```

     - Replace:

```tsx
const { timeZone } = usePreferredTimeZone()
const todayIso = todayInTimeZone(timeZone)
// Static message.error does not render under React 19 (see CleanerList for the same fix).
```

     - Find:

```tsx
await createCleanerWithCompanies(supabase, {
  first_name: values.first_name,
  middle_name: values.middle_name,
  last_name: values.last_name,
  company_ids: values.company_ids ?? [],
  ...toCapacityHoursPayload(values),
})
```

     - Replace:

```tsx
await createCleanerWithCompanies(supabase, {
  first_name: values.first_name,
  middle_name: values.middle_name,
  last_name: values.last_name,
  company_ids: values.company_ids ?? [],
  company_started_at: buildCompanyStartedAtPayload({
    companyIds: values.company_ids ?? [],
    pickedDates: values.company_started_at,
    timeZone,
  }),
  ...toCapacityHoursPayload(values),
})
```

     - Find:

```tsx
        initialValues={{
          effective_from: dayjs(todayInTimeZone(timeZone)),
          effective_to: null,
        }}
```

     - Replace:

```tsx
        initialValues={{
          effective_from: dayjs(todayIso),
          effective_to: null,
        }}
```

     - Find:

```tsx
<Form.Item label="Companies" name="company_ids">
  <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
</Form.Item>
```

     - Replace:

```tsx
<CompanyLinksFields companySelectProps={companySelectProps} todayIso={todayIso} />
```

- **Edit `src/features/cleaners/pages/CleanerEdit.tsx`**:
  - Find:

```tsx
import { App, Col, Divider, Form, Input, Row, Select } from 'antd'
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
```

     - Replace:

```tsx
import { App, Col, Divider, Form, Input, Row } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate, useParams } from 'react-router'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CleanerHoursPeriods } from '@/features/cleaners/components/CleanerHoursPeriods'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import {
  buildCompanyStartedAtPayload,
  toInitialCompanyStartedAt,
} from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, CleanerHoursSummary, Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
  company_started_at?: Record<string, Dayjs | null>
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

// The cleaner with their company links and capacity hours periods.
type CleanerWithLinks = Cleaner & {
  company_cleaners: { company_id: string; created_at: string }[]
  cleaners_hours: CleanerHoursSummary[]
}
```

     - Find:

```tsx
    meta: {
      select: '*, company_cleaners(company_id), cleaners_hours(id, hours, effective_period)',
    },
```

     - Replace:

```tsx
    meta: {
      select:
        '*, company_cleaners(company_id, created_at), cleaners_hours(id, hours, effective_period)',
    },
```

     - Find:

```tsx
  const hasRecordedHours = (cleaner?.cleaners_hours.length ?? 0) > 0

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
```

     - Replace:

```tsx
  const hasRecordedHours = (cleaner?.cleaners_hours.length ?? 0) > 0
  const initialStartDates = cleaner
    ? toInitialCompanyStartedAt(cleaner.company_cleaners, timeZone)
    : { formDates: {}, isoDates: {} }

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await updateCleanerWithCompanies(supabase, {
        id,
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
        company_started_at: buildCompanyStartedAtPayload({
          companyIds: values.company_ids ?? [],
          pickedDates: values.company_started_at,
          initialIsoDates: initialStartDates.isoDates,
          timeZone,
        }),
        ...toCapacityHoursPayload(values),
      })
```

     - Find:

```tsx
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
            hours: null,
```

     - Replace:

```tsx
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
            company_started_at: initialStartDates.formDates,
            hours: null,
```

     - Find:

```tsx
<Form.Item label="Companies" name="company_ids">
  <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
</Form.Item>
```

     - Replace:

```tsx
<CompanyLinksFields companySelectProps={companySelectProps} todayIso={todayIso} />
```

- **Edit `src/features/cleaners/pages/CompanyCleanerCreate.tsx`**:
  - Find:

```tsx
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
```

     - Replace:

```tsx
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { buildCompanyStartedAtPayload } from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  cleaner_id: string
  company_ids: string[]
  company_started_at?: Record<string, Dayjs | null>
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}
```

     - Find:

```tsx
const { timeZone } = usePreferredTimeZone()
const { message } = App.useApp()
```

     - Replace:

```tsx
const { timeZone } = usePreferredTimeZone()
const todayIso = todayInTimeZone(timeZone)
const { message } = App.useApp()
```

     - Find:

```tsx
await linkCleanerCompanies(supabase, {
  cleanerId: values.cleaner_id,
  companyIds: values.company_ids,
  ...toCapacityHoursPayload(values),
})
```

     - Replace:

```tsx
await linkCleanerCompanies(supabase, {
  cleanerId: values.cleaner_id,
  companyIds: values.company_ids,
  companyStartedAt: buildCompanyStartedAtPayload({
    companyIds: values.company_ids,
    pickedDates: values.company_started_at,
    timeZone,
  }),
  ...toCapacityHoursPayload(values),
})
```

     - Find:

```tsx
        initialValues={{
          effective_from: dayjs(todayInTimeZone(timeZone)),
          effective_to: null,
        }}
```

     - Replace:

```tsx
        initialValues={{
          effective_from: dayjs(todayIso),
          effective_to: null,
        }}
```

     - Find:

```tsx
<Form.Item
  label="Companies"
  name="company_ids"
  rules={[{ required: true, message: 'Choose at least one company' }]}
>
  <Select {...companySelectProps} mode="multiple" placeholder="Companies" />
</Form.Item>
```

     - Replace:

```tsx
<CompanyLinksFields companySelectProps={companySelectProps} todayIso={todayIso} required />
```

- **Edit `src/features/cleaners/utils/companyFilter.test.ts`**:
  - Find:

```ts
    company_cleaners: companyIds.map((company_id, i) => ({
      id: `link-${String(i)}`,
      cleaner_id: 'c1',
      company_id,
      companies: null,
    })),
```

     - Replace:

```ts
    company_cleaners: companyIds.map((company_id, i) => ({
      id: `link-${String(i)}`,
      cleaner_id: 'c1',
      company_id,
      created_at: '2026-01-01T00:00:00+00:00',
      companies: null,
    })),
```

- **Edit `src/features/cleaners/pages/CleanerList.test.tsx`**:
  - Find:

```ts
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
```

     - Replace:

```ts
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: TIDY_TEAM_ID,
        created_at: '2026-01-15T19:00:00+00:00',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        created_at: '2026-02-20T19:00:00+00:00',
        companies: { name: 'Maids in Pink', color_motif: 'magenta' },
      },
```

     - Find:

```ts
          select:
            '*, company_cleaners(id, company_id, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
```

     - Replace:

```ts
          select:
            '*, company_cleaners(id, company_id, created_at, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
```

     - Find:

```ts
it('shows each company of a cleaner as a pill in its colour', () => {
  renderList()
  const row = screen.getByRole('row', { name: /Zed Adams/ })
  expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
  expect(within(row).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
})
```

     - Replace:

```ts
it('shows each company of a cleaner as a pill in its colour with its started date', () => {
  renderList()
  const row = screen.getByRole('row', { name: /Zed Adams/ })
  expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
  expect(within(row).getByText('Started Jan 15, 2026')).toBeInTheDocument()
  expect(within(row).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
  expect(within(row).getByText('Started Feb 20, 2026')).toBeInTheDocument()
})
```

- **Edit `src/features/cleaners/pages/CleanerCreate.test.tsx`**:
  - Find:

```ts
  it('saves a cleaner with no companies', async () => {
```

     - Replace:

```ts
  it('saves a custom started working at date for a selected company', async () => {
    render(<CleanerCreate />)
    await fillRequired()
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))

    const startedInput = screen.getByLabelText('The Tidy Team started working at')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2026-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        company_ids: ['co1'],
        company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
      }),
    )
  })

  it('saves a cleaner with no companies', async () => {
```

- **Edit `src/features/cleaners/pages/CleanerEdit.test.tsx`**:
  - Find:

```ts
  company_cleaners: [{ company_id: 'co1' }],
```

     - Replace:

```ts
  company_cleaners: [{ company_id: 'co1', created_at: '2026-01-15T19:00:00+00:00' }],
```

     - Find:

```ts
  it("shows the cleaner's current companies as selected", () => {
    render(<CleanerEdit />)
    expect(screen.getByText('Cleaner details')).toBeInTheDocument()
    expect(screen.getByText('Capacity hours')).toBeInTheDocument()
    expect(screen.getByTitle('The Tidy Team')).toBeInTheDocument()
    expect(screen.queryByTitle('Maids in Pink')).not.toBeInTheDocument()
  })
```

     - Replace:

```ts
  it("shows the cleaner's current companies as selected with their started dates", () => {
    render(<CleanerEdit />)
    expect(screen.getByText('Cleaner details')).toBeInTheDocument()
    expect(screen.getByText('Capacity hours')).toBeInTheDocument()
    expect(screen.getByTitle('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByLabelText('The Tidy Team started working at')).toHaveValue('2026-01-15')
    expect(screen.queryByTitle('Maids in Pink')).not.toBeInTheDocument()
  })

  it('omits company_started_at when existing company start dates are unchanged', async () => {
    render(<CleanerEdit />)
    await userEvent.clear(screen.getByLabelText('First name'))
    await userEvent.type(screen.getByLabelText('First name'), 'Ada2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada2',
        company_ids: ['co1'],
        company_started_at: undefined,
      }),
    )
  })

  it('sends company_started_at when an existing company start date is changed', async () => {
    render(<CleanerEdit />)
    const startedInput = screen.getByLabelText('The Tidy Team started working at')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2025-12-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        company_ids: ['co1'],
        company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
      }),
    )
  })
```

- **Edit `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`**:
  - Find:

```ts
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
```

     - Replace:

```ts
expect(linkCleanerCompanies).toHaveBeenCalledWith(
  {},
  {
    cleanerId: 'k1',
    companyIds: ['co1', 'co2'],
    companyStartedAt: {
      co1: expect.any(String) as string,
      co2: expect.any(String) as string,
    },
    hours: null,
    effectiveFrom: null,
    effectiveTo: null,
  },
)
```

     - Find:

```ts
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
```

     - Replace:

```ts
expect(linkCleanerCompanies).toHaveBeenCalledWith(
  {},
  {
    cleanerId: 'k1',
    companyIds: ['co1'],
    companyStartedAt: { co1: expect.any(String) as string },
    hours: 30,
    effectiveFrom: '2027-03-01',
    effectiveTo: null,
  },
)
```

     - Find:

```ts
  it('does not save until a company is chosen', async () => {
```

     - Replace:

```ts
  it('saves a custom started working at date alongside company links', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByLabelText('Companies'))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))

    const startedInput = screen.getByLabelText('The Tidy Team started working at')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2026-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1'],
        companyStartedAt: { co1: '2026-01-15T19:00:00.000Z' },
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      },
    )
  })

  it('does not save until a company is chosen', async () => {
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaners/`
- **Expect:** All tests in `src/features/cleaners/` pass without needing `.env.local`.

---

### Phase 5: E2E check and full gate (T3C-F129)

10. **Verify the `Created` column header in `e2e/clients.spec.ts`.**

- **Edit `e2e/clients.spec.ts`**:
  - Find:

```ts
await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()
```

     - Replace:

```ts
await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
await expect(page.getByRole('columnheader', { name: /Created/ })).toBeVisible()
await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()
```

11. **Run formatting check and the full repository gate.**
    - Check formatting on touched files: `pnpm format:check` (or `pnpm exec prettier --write` on touched files only if needed).
    - Run the full gate: `pnpm test:all` and also verify Vitest runs without `.env.local`: `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`.
    - **Gate:** `pnpm format:check && pnpm test:all && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
    - **Expect:** Prettier check, ESLint, TypeScript (`tsc -b`), Vitest (with and without `.env.local`), pgTAP (`pnpm test:db`), Deno tests (`pnpm test:fn`), and Playwright E2E (`pnpm test:e2e`) all pass with exit code `0`.

## Rollback

- Before merging or pushing: reset the feature branch or revert its commits.
- Against a persistent database (if migration `0103` was applied): restore from the Step 0 `pg_dump`, or run a compensating migration that drops `clients.created_at`, `clients_created_at_idx`, `company_cleaners.created_at`, `parse_timestamptz_param`, and restores `get_clients` (`0077`), `link_cleaner_companies` (`0086`), `create_and_assign_cleaners` (`0088`), and `update_cleaner_and_companies` (`0088`).

## Conventional commits

- **Branch:** `feat/T3C-B128-F129-S130-Clients-And-Company-Cleaners-Created-At`
- **PR title:** `feat(db,web): add created_at to clients and company_cleaners`
- **Ordered commits:**
  1. `feat(db): add created_at to clients and company_cleaners`
     - Stage: `supabase/migrations/0103_clients_and_company_cleaners_created_at.sql`, `src/types/database.types.ts`
     - Footer: `Refs: T3C-B128` + `Co-Authored-By: <model name> <vendor noreply address>`
  2. `test(db): cover created_at on clients, company_cleaners, and RPCs`
     - Stage: `supabase/tests/database/clients.test.sql`, `supabase/tests/database/company_cleaners.test.sql`, `supabase/tests/database/get_clients.test.sql`, `supabase/tests/database/create_and_assign_cleaners.test.sql`, `supabase/tests/database/update_cleaner_and_companies.test.sql`, `supabase/tests/database/cleaners_hours.test.sql`
     - Footer: `Refs: T3C-B128` + `Co-Authored-By: <model name> <vendor noreply address>`
  3. `feat(db): seed realistic created_at dates for clients and cleaners`
     - Stage: `supabase/seeds/08_clients.sql`, `supabase/seeds/11_company_cleaners.sql`
     - Footer: `Refs: T3C-S130` + `Co-Authored-By: <model name> <vendor noreply address>`
  4. `test(db): verify staggered created_at dates in local seeds`
     - Stage: `supabase/tests/database/seed_created_at.test.sql`
     - Footer: `Refs: T3C-S130` + `Co-Authored-By: <model name> <vendor noreply address>`
  5. `feat(web): display created_at on clients pages`
     - Stage: `src/shared/time-zone/timeZone.ts`, `src/features/clients/utils/clientQuery.ts`, `src/features/clients/utils/clientUrlQuery.ts`, `src/features/clients/api/fetchClients.ts`, `src/features/clients/api/fetchClient.ts`, `src/features/clients/pages/ClientList.tsx`, `src/features/clients/pages/ClientShow.tsx`, `src/features/clients/pages/ClientEdit.tsx`
     - Footer: `Refs: T3C-F129` + `Co-Authored-By: <model name> <vendor noreply address>`
  6. `test(web): update and add client created_at and formatDate tests`
     - Stage: `src/shared/time-zone/timeZone.test.ts`, `src/features/clients/utils/clientUrlQuery.test.ts`, `src/features/clients/api/fetchClients.test.ts`, `src/features/clients/api/fetchClient.test.ts`, `src/features/clients/pages/ClientList.test.tsx`, `src/features/clients/pages/ClientShow.test.tsx`, `src/features/clients/pages/ClientEdit.test.tsx`
     - Footer: `Refs: T3C-F129` + `Co-Authored-By: <model name> <vendor noreply address>`
  7. `feat(web): display and edit company_cleaners started working at date`
     - Stage: `src/features/cleaners/utils/companyStartDates.ts`, `src/features/cleaners/api/types.ts`, `src/features/cleaners/api/createCleanerWithCompanies.ts`, `src/features/cleaners/api/updateCleanerWithCompanies.ts`, `src/features/cleaners/api/linkCleanerCompanies.ts`, `src/features/cleaners/components/CompanyLinksFields.tsx`, `src/features/cleaners/pages/CleanerList.tsx`, `src/features/cleaners/pages/CleanerCreate.tsx`, `src/features/cleaners/pages/CleanerEdit.tsx`, `src/features/cleaners/pages/CompanyCleanerCreate.tsx`
     - Footer: `Refs: T3C-F129` + `Co-Authored-By: <model name> <vendor noreply address>`
  8. `test(web,e2e): cover cleaner started working at dates and client Created header`
     - Stage: `src/features/cleaners/utils/companyStartDates.test.ts`, `src/features/cleaners/utils/companyFilter.test.ts`, `src/features/cleaners/api/createCleanerWithCompanies.test.ts`, `src/features/cleaners/api/updateCleanerWithCompanies.test.ts`, `src/features/cleaners/api/linkCleanerCompanies.test.ts`, `src/features/cleaners/pages/CleanerList.test.tsx`, `src/features/cleaners/pages/CleanerCreate.test.tsx`, `src/features/cleaners/pages/CleanerEdit.test.tsx`, `src/features/cleaners/pages/CompanyCleanerCreate.test.tsx`, `e2e/clients.spec.ts`
     - Footer: `Refs: T3C-F129` + `Co-Authored-By: <model name> <vendor noreply address>`
