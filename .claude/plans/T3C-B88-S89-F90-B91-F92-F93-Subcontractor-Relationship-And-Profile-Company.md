# T3C-NNN Reverse Subcontractor Mapping, Many-to-Many Company Links, and `profiles.company_id` Invoice Prefill

> **Status: DRAFT (2026-12-21).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted files in `git status --short` (`deno.lock`, `e2e/auth.spec.ts`, `e2e/cleaning-jobs.spec.ts`, `package.json`, `playwright.config.ts`, `src/app/App.tsx`, `.claude/plans/T3C-B32-Logs-Table.md`, `.claude/plans/T3C-B56-Logs-Seed.md`, `.claude/pr/`, `e2e/demo/`, `playwright.demo.config.ts`, `src/app/AuthGate.tsx`, `src/app/AuthGate.test.tsx`) and never stage or overwrite them unless explicitly part of a step below.

## User story

As operations, The Tidy Team works as a subcontractor for Maids in Pink and Diamond MIP (they give us cleaning jobs), rather than the other way around. Additionally, each user profile needs a `company_id` identifying which company the user works for, so Create Invoice automatically pre-fills `Issued by` (on manual navigation as well as from cleaning jobs) and automatically maps `Bill to` when creating an invoice from cleaning jobs of a company we work for.

## Why

- `supabase/seeds/02_companies.sql` currently sets `works_for_company_id = The Tidy Team` on Maids in Pink and Diamond MIP, which is backwards: The Tidy Team works for both Maids in Pink and Diamond MIP.
- A single `companies.works_for_company_id` UUID column cannot represent one subcontractor working for multiple parent companies (`The Tidy Team` working for both `Maids in Pink` and `Diamond MIP`). Replacing it with a join table `public.company_subcontractors` models the many-to-many relationship cleanly while preserving the one-level (no-chaining, no-cycle) invariant.
- `profiles` currently has no `company_id`, so `InvoiceForm` hardcodes `DEFAULT_ISSUER_NAME = 'The Tidy Team'` as fallback and `CleaningJobList` / `invoicePrefill` previously derived the issuer/bill-to mapping from the backwards `works_for_company_id` direction.
- Adding a boolean `"default"` column on `companies` (true for The Tidy Team, false for all other companies) eliminates the hardcoded company name assumption in `InvoiceForm`.
- Adding `profiles.company_id` (column-protected, editable by Super Admin on `/users`, seeded to The Tidy Team for the seeded accounts) lets both manual `/invoices/create` and job/client-triggered invoice creation pre-fill `Issued by` from the signed-in user's company (falling back to the company with `default = true` when `profiles.company_id` is null) and map `Bill to` to the parent company whenever the jobs belong to a company that the user's company works for.

## Facts (verified 2026-12-21)

1. Branch `main` at commit `614fe5b`. Latest migration is `supabase/migrations/0082_invoice_templates_billed_to.sql`. Next free migration numbers are **`0083`**, **`0084`**, and **`0085`**. Latest architecture doc is `docs/architecture/0023-Route-Code-Splitting.md`. Next free number is **`0024`**.
2. `supabase/migrations/0066_companies_works_for.sql:6-15` added `companies.works_for_company_id uuid references public.companies (id) on delete restrict`, `companies_not_own_subcontractor`, and `companies_works_for_company_id_idx`.
3. `supabase/migrations/0067_assign_subcontractor_company.sql:14-99` defines `assign_subcontractor_company(p_parent_company_id uuid, p_child_company_ids uuid[])`, which rejects a child that already works for a different parent (`works_for_company_id <> p_parent_company_id`).
4. `supabase/migrations/0072_save_company.sql:16-99` defines `save_company` with `p_works_for_company_id uuid default null` (4th parameter) and `p_subcontractor_ids uuid[] default null` (17th parameter).
5. `supabase/seeds/02_companies.sql:10-16` inserts `The Tidy Team` (`b0000000-0000-0000-0000-000000000001`), `Maids in Pink` (`b0000000-0000-0000-0000-000000000003`), and `Diamond MIP` (`b0000000-0000-0000-0000-000000000004`), setting `works_for_company_id` on the latter two to The Tidy Team.
6. `supabase/config.jsonc:82-84` loads `./seeds/01_users.sql` before `./seeds/02_companies.sql`. Therefore seeded `profiles.company_id` updates must run in `02_companies.sql` (after companies exist), not in `01_users.sql`.
7. `supabase/migrations/0001_init.sql:79-80`, `0027_profiles_preferred_time_zone.sql:24`, and `0073_profiles_preferred_theme.sql:11` grant column-level `update` on `public.profiles` only for `display_name`, `preferred_time_zone`, and `preferred_theme`. `role_id` is only writable via `security definer` function `public.admin_update_profile(p_user_id uuid, p_display_name text, p_role_id uuid)` (`supabase/migrations/0005_user_admin.sql:20-56`).
8. `supabase/tests/database/rbac.test.sql:61-69` fails if any `public` table lacks an `app_permissions` row for every role (`Admin`, `User`, `Super Admin`).
9. `src/features/companies/` currently uses `works_for_company_id` in `CompanyList.tsx` (with `companyTree.ts` nesting under one parent), `CompanyCreate.tsx`, `CompanyEdit.tsx`, `WorksForCompanyField.tsx`, `saveCompany.ts`, and `subcontractorOptions.ts`.
10. `src/features/users/` (`UserList.tsx`, `UserEdit.tsx`, `updateUserProfile.ts`) reads and updates `profiles` (`display_name`, `role_id`).
11. `src/shared/invoice-prefill/invoicePrefill.ts:169-204` defines `BuildJobInvoiceUrlOptions` (`worksForCompanyId`) and `buildCreateInvoiceUrlFromJobs`, used by `CleaningJobList.tsx:726,800-808`, `CleaningJobShow.tsx:122-131`, and `ClientList.tsx:165-168,350-364`.
12. `src/features/invoices/utils/invoiceForm.ts:8-9` defines `DEFAULT_ISSUER_NAME = 'The Tidy Team'`, and `src/features/invoices/components/InvoiceForm.tsx:38,197-203` sets `issued_by_company_id` to the first company matching `DEFAULT_ISSUER_NAME` when the field has no value.
13. `package.json:14,19,24` defines `"test": "vitest run"`, `"db:types": "supabase gen types typescript --local > src/types/database.types.ts"`, and `"test:all"`. Note `e2e/cleaning-jobs.spec.ts` has local modifications in the working tree; do not revert them and do not touch `e2e/cleaning-jobs.spec.ts`.

## Decisions already made (do not reopen)

- **Many-to-many join table `public.company_subcontractors`:** Replaces `companies.works_for_company_id`. Columns: `company_id uuid not null references public.companies (id) on delete restrict` (the parent company that hires the subcontractor) and `subcontractor_id uuid not null references public.companies (id) on delete cascade` (the subcontractor company working for `company_id`), `primary key (company_id, subcontractor_id)`, `check (company_id <> subcontractor_id)`.
- **One-level hierarchy (no chains, no cycles):** A company that works for another company (`subcontractor_id = X`) cannot have subcontractors (`company_id = X`), and vice versa. Enforced both in a `before insert or update` trigger on `company_subcontractors` (errcode `23514`) and with clear messages in `assign_subcontractor_company` and `assign_works_for_companies`. A subcontractor *can* work for multiple parent companies (e.g., The Tidy Team works for Maids in Pink and Diamond MIP).
- **Companies List UI:** Switch `CompanyList.tsx` from a single-parent tree to a flat table (removing `companyTree.ts` / `companyTree.test.ts`), because a company working for two parents cannot appear under two parents with one `rowKey="id"`. Show columns `Default` (`Default` tag / `No`), `Subcontractor` (`Yes` / `No`), `Works for` (`<CompanyTag>` list or `None`), and `Sub-contractors` (`<CompanyTag>` list or `None`). Add a `Default company` dropdown (`<Select aria-label="Default company">`) above the table so Admin/Super Admin users can switch the default company atomically via `set_default_company(p_company_id)`.
- **`profiles.company_id` access control:** Nullable FK `references public.companies (id) on delete set null`. NOT granted for direct `UPDATE` by `authenticated`. Updated exclusively by a Super Admin via `admin_update_profile(p_user_id, p_display_name, p_role_id, p_company_id default null)` from `/users/edit/:id`. Unlike `role_id`, a Super Admin *may* change their own `company_id`.
- **Reading the signed-in user's company:** Add `companyId` to `IdentityInfo` in `src/app/providers/authProvider.ts`, and create `useUserCompany` in `src/shared/auth/useUserCompany.ts` using `useGetIdentity` + `useOne<Profile>` (never importing `@/shared/supabase`, sharing React Query's `profiles` detail cache so `UserEdit` invalidations apply immediately without waiting 30s).
- **Default company (`companies.default`):** Migration `0084_companies_default.sql` adds `"default" boolean not null default false` to `public.companies`, enforces a single default company via `before insert or update` trigger `companies_enforce_single_default` (errcode `23514`) and partial unique index `companies_single_default_idx` (`where "default"`), and adds `set_default_company(p_company_id uuid)` (`security invoker`, checks `has_permission('companies', 'update')`) to atomically swap the default. Migration sets `The Tidy Team` to `true` and all other companies to `false`, and `02_companies.sql` explicitly sets `true` for `The Tidy Team` and `false` for `Maids in Pink` and `Diamond MIP`. `DEFAULT_ISSUER_NAME` is removed from `invoiceForm.ts` and `InvoiceForm.tsx`.
- **Invoice `Issued by` and `Bill to` mapping:**
  - Manual `/invoices/create`: wait until `useUserCompany().isLoaded` and `companies.length > 0`, then prefill `issued_by_company_id` with `profileCompanyId` (when present in `companies`), falling back to `companies.find((company) => company.default)?.id` if `profiles.company_id` is null.
  - From cleaning jobs (`buildCreateInvoiceUrlFromJobs`) and clients (`buildCreateInvoiceUrlForClient`):
    - `issuerId`: `options.userCompanyId || first.company_id`
    - When `options.worksForCompanyIds?.includes(first.company_id)` (meaning the user's company is a subcontractor working for the job's company, e.g., The Tidy Team invoicing jobs of Maids in Pink or Diamond MIP): always set `billToKind = 'company'`, `billToCompanyId = first.company_id`, `clientId = undefined` (for 1 or N jobs, same or different clients), and suppress `needsClientWarning` on `CleaningJobList`.
    - Otherwise (direct company jobs or unassigned user company): `allSameClient ? client : company (undefined)` as before.

### Open question (does not block)

- When deploying to UAT/production (`supabase db push --remote`), existing user rows in `profiles` will have `company_id = null` until a Super Admin assigns each user's company on `/users`. Until assigned, `InvoiceForm` safely falls back to the company marked `"default" = true` (`The Tidy Team`).

## Out of scope

- Allowing a company to be both a parent and a subcontractor simultaneously (multi-level chains).
- Allowing a normal User or Admin (non-Super-Admin) to change `profiles.company_id` from `/profile`.
- Adding a `"default"` toggle on the Companies create/edit form (switching is done via the `Default company` dropdown on the Companies table).
- Combining cleaning jobs from multiple different companies (e.g., Maids in Pink + Diamond MIP) into a single invoice (an invoice has only one `bill_to_company_id`).
- Modifying `e2e/cleaning-jobs.spec.ts` or `package.json`.

---

## Steps

### Phase 1: Schema, RPCs, Seed Data, and pgTAP Tests for `company_subcontractors`

#### Step 0. Branch and baseline

```bash
git checkout -b feat/T3C-NNN-Subcontractor-Relationship-And-Profile-Company
ls supabase/migrations | tail -n 1
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
```

**Expect:**
- Checked out new branch `feat/T3C-NNN-Subcontractor-Relationship-And-Profile-Company`
- `0082_invoice_templates_billed_to.sql`
- `supabase_db_dispatch-tracker` (if not running, run `pnpm db:start` and re-check)

#### Step 1. Create migration `supabase/migrations/0083_company_subcontractors.sql`

Create `supabase/migrations/0083_company_subcontractors.sql` in full:

```sql
-- 0083_company_subcontractors: replace single-parent companies.works_for_company_id with a
-- many-to-many join table company_subcontractors so one subcontractor can work for multiple parent
-- companies (e.g. The Tidy Team works for Maids in Pink and Diamond MIP), while keeping a strict
-- one-level hierarchy (no company both works for another company and has subcontractors).

-- 1. Join table: company_id hires subcontractor_id (subcontractor_id works for company_id).
create table public.company_subcontractors (
  company_id       uuid not null references public.companies (id) on delete restrict,
  subcontractor_id uuid not null references public.companies (id) on delete cascade,
  primary key (company_id, subcontractor_id),
  constraint company_subcontractors_not_self check (company_id <> subcontractor_id)
);

create index company_subcontractors_subcontractor_id_idx
  on public.company_subcontractors (subcontractor_id);

-- Enforce one-level hierarchy at the table level even for direct SQL/PostgREST writes:
-- a company with parents cannot have subcontractors, and a company with subcontractors cannot
-- have parents.
create or replace function public.company_subcontractors_check_no_chain()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.company_subcontractors
     where subcontractor_id = new.company_id
  ) then
    raise exception 'A company that works for another company cannot have subcontractors'
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.company_subcontractors
     where company_id = new.subcontractor_id
  ) then
    raise exception 'A company in this list has subcontractors of its own'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger company_subcontractors_enforce_no_chain
  before insert or update on public.company_subcontractors
  for each row execute function public.company_subcontractors_check_no_chain();

-- 2. RLS, explicit grants, and app_permissions (Admin & Super Admin read/write; User reads).
alter table public.company_subcontractors enable row level security;

revoke all on public.company_subcontractors from anon, authenticated;
grant select, insert, update, delete on public.company_subcontractors to authenticated;

create policy company_subcontractors_select
  on public.company_subcontractors for select to authenticated
  using ((select public.has_permission('company_subcontractors', 'read')));

create policy company_subcontractors_insert
  on public.company_subcontractors for insert to authenticated
  with check ((select public.has_permission('company_subcontractors', 'create')));

create policy company_subcontractors_update
  on public.company_subcontractors for update to authenticated
  using ((select public.has_permission('company_subcontractors', 'update')))
  with check ((select public.has_permission('company_subcontractors', 'update')));

create policy company_subcontractors_delete
  on public.company_subcontractors for delete to authenticated
  using ((select public.has_permission('company_subcontractors', 'delete')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'company_subcontractors', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'company_subcontractors', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'company_subcontractors', true, true,  true,  true);

-- 3. Migrate any existing single-parent links, then drop the old column.
insert into public.company_subcontractors (company_id, subcontractor_id)
select works_for_company_id, id
  from public.companies
 where works_for_company_id is not null
on conflict (company_id, subcontractor_id) do nothing;

drop index if exists public.companies_works_for_company_id_idx;

alter table public.companies
  drop constraint if exists companies_not_own_subcontractor,
  drop constraint if exists companies_works_for_company_id_fkey,
  drop column if exists works_for_company_id;

-- 4. Update assign_subcontractor_company: sets the full list of subcontractors for a parent.
-- A subcontractor may work for multiple parent companies, but cannot have subcontractors of its own,
-- and the parent cannot work for another company.
create or replace function public.assign_subcontractor_company(
  p_parent_company_id uuid,
  p_child_company_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_children uuid[];
  v_found    integer;
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_parent_company_id is null
     or p_child_company_ids is null
     or exists (select 1 from unnest(p_child_company_ids) as c where c is null) then
    raise exception 'A company and a list of subcontractors are required' using errcode = '22004';
  end if;

  v_children := array(select distinct c from unnest(p_child_company_ids) as c);

  if p_parent_company_id = any (v_children) then
    raise exception 'A company cannot be its own subcontractor' using errcode = '23514';
  end if;

  perform 1
    from public.companies
   where id = p_parent_company_id
      or id = any (v_children)
   order by id
     for update;

  if not exists (select 1 from public.companies where id = p_parent_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select count(*) into v_found from public.companies where id = any (v_children);
  if v_found <> coalesce(cardinality(v_children), 0) then
    raise exception 'One of the subcontractors no longer exists' using errcode = '23503';
  end if;

  if coalesce(cardinality(v_children), 0) > 0 then
    if exists (
      select 1 from public.company_subcontractors where subcontractor_id = p_parent_company_id
    ) then
      raise exception 'A company that works for another company cannot have subcontractors'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.company_subcontractors where company_id = any (v_children)
    ) then
      raise exception 'A company in this list has subcontractors of its own'
        using errcode = '23514';
    end if;
  end if;

  delete from public.company_subcontractors
   where company_id = p_parent_company_id
     and not (subcontractor_id = any (v_children));

  insert into public.company_subcontractors (company_id, subcontractor_id)
  select p_parent_company_id, c
    from unnest(v_children) as c
  on conflict (company_id, subcontractor_id) do nothing;
end;
$$;

revoke execute on function public.assign_subcontractor_company(uuid, uuid[]) from public, anon;
grant  execute on function public.assign_subcontractor_company(uuid, uuid[]) to authenticated;

-- 5. Symmetric RPC: sets the full list of parent companies that p_company_id works for.
create or replace function public.assign_works_for_companies(
  p_company_id        uuid,
  p_parent_company_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_parents uuid[];
  v_found   integer;
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_company_id is null
     or p_parent_company_ids is null
     or exists (select 1 from unnest(p_parent_company_ids) as p where p is null) then
    raise exception 'A company and a list of parent companies are required' using errcode = '22004';
  end if;

  v_parents := array(select distinct p from unnest(p_parent_company_ids) as p);

  if p_company_id = any (v_parents) then
    raise exception 'A company cannot work for itself' using errcode = '23514';
  end if;

  perform 1
    from public.companies
   where id = p_company_id
      or id = any (v_parents)
   order by id
     for update;

  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select count(*) into v_found from public.companies where id = any (v_parents);
  if v_found <> coalesce(cardinality(v_parents), 0) then
    raise exception 'One of the parent companies no longer exists' using errcode = '23503';
  end if;

  if coalesce(cardinality(v_parents), 0) > 0 then
    if exists (
      select 1 from public.company_subcontractors where company_id = p_company_id
    ) then
      raise exception 'A company with subcontractors cannot work for another company'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.company_subcontractors where subcontractor_id = any (v_parents)
    ) then
      raise exception 'A company in this list works for another company'
        using errcode = '23514';
    end if;
  end if;

  delete from public.company_subcontractors
   where subcontractor_id = p_company_id
     and not (company_id = any (v_parents));

  insert into public.company_subcontractors (company_id, subcontractor_id)
  select p, p_company_id
    from unnest(v_parents) as p
  on conflict (company_id, subcontractor_id) do nothing;
end;
$$;

revoke execute on function public.assign_works_for_companies(uuid, uuid[]) from public, anon;
grant  execute on function public.assign_works_for_companies(uuid, uuid[]) to authenticated;

-- 6. Update save_company: replace p_works_for_company_id uuid with p_works_for_company_ids uuid[].
drop function if exists public.save_company(
  uuid, text, text, uuid, text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
);

create function public.save_company(
  p_company_id            uuid default null,
  p_name                  text default null,
  p_color_motif           text default null,
  p_works_for_company_ids uuid[] default null,
  p_email                 text default null,
  p_contact_no            text default null,
  p_messenger_link        text default null,
  p_whatsapp              text default null,
  p_invoice_email         text default null,
  p_gst_percent           numeric default null,
  p_address_line_1        text default null,
  p_address_line_2        text default null,
  p_city                  text default null,
  p_province_state        text default null,
  p_postal_code           text default null,
  p_country_code          text default null,
  p_subcontractor_ids     uuid[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
begin
  if nullif(btrim(p_name), '') is null then
    raise exception 'A name is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_email), '') is null then
    raise exception 'An email is required' using errcode = '22004';
  end if;
  if coalesce(cardinality(p_works_for_company_ids), 0) > 0
     and coalesce(cardinality(p_subcontractor_ids), 0) > 0 then
    raise exception 'A company cannot both work for another company and have subcontractors'
      using errcode = '23514';
  end if;

  if p_company_id is null then
    if not public.has_permission('companies', 'create') then
      raise exception 'You do not have permission to add companies' using errcode = '42501';
    end if;

    insert into public.companies (name, color_motif, email, contact_no, messenger_link, whatsapp)
    values (btrim(p_name), p_color_motif, btrim(p_email),
            nullif(btrim(p_contact_no), ''), nullif(btrim(p_messenger_link), ''), nullif(btrim(p_whatsapp), ''))
    returning id into v_company_id;
  else
    if not public.has_permission('companies', 'update') then
      raise exception 'You do not have permission to change companies' using errcode = '42501';
    end if;

    update public.companies
       set name           = btrim(p_name),
           color_motif    = p_color_motif,
           email          = btrim(p_email),
           contact_no     = nullif(btrim(p_contact_no), ''),
           messenger_link = nullif(btrim(p_messenger_link), ''),
           whatsapp       = nullif(btrim(p_whatsapp), '')
     where id = p_company_id;

    if not found then
      raise exception 'That company no longer exists' using errcode = '23503';
    end if;
    v_company_id := p_company_id;
  end if;

  perform public.save_company_billing_details(
    v_company_id,
    p_invoice_email, p_gst_percent,
    p_address_line_1, p_address_line_2, p_city, p_province_state, p_postal_code, p_country_code
  );

  -- Clear empty arrays first so switching roles (parent <-> subcontractor) in one call succeeds.
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) = 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) = 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;
  if p_works_for_company_ids is not null and cardinality(p_works_for_company_ids) > 0 then
    perform public.assign_works_for_companies(v_company_id, p_works_for_company_ids);
  end if;
  if p_subcontractor_ids is not null and cardinality(p_subcontractor_ids) > 0 then
    perform public.assign_subcontractor_company(v_company_id, p_subcontractor_ids);
  end if;

  return v_company_id;
end;
$$;

revoke execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) from public, anon;
grant execute on function public.save_company(
  uuid, text, text, uuid[], text, text, text, text, text, numeric, text, text, text, text, text, text, uuid[]
) to authenticated;
```

#### Step 2. Create migration `supabase/migrations/0084_companies_default.sql` and update `supabase/seeds/02_companies.sql`

1. Create `supabase/migrations/0084_companies_default.sql` in full:

```sql
-- 0084_companies_default: mark at most one company as the default issuer when a user profile has
-- no company_id set. Sets The Tidy Team to true and all other companies to false, enforces the
-- single-default rule in a trigger and partial unique index, and provides set_default_company(uuid)
-- so the Companies page can switch the default company atomically.

alter table public.companies
  add column "default" boolean not null default false;

create or replace function public.companies_check_single_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new."default" and exists (
    select 1
      from public.companies
     where "default"
       and id is distinct from new.id
  ) then
    raise exception 'Only one company can be the default' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger companies_enforce_single_default
  before insert or update of "default" on public.companies
  for each row execute function public.companies_check_single_default();

update public.companies
   set "default" = (name = 'The Tidy Team');

create unique index companies_single_default_idx
  on public.companies ("default")
  where "default";

create or replace function public.set_default_company(
  p_company_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('companies', 'update') then
    raise exception 'You do not have permission to change companies' using errcode = '42501';
  end if;

  if p_company_id is null then
    raise exception 'A company is required' using errcode = '22004';
  end if;

  perform 1 from public.companies order by id for update;

  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  update public.companies
     set "default" = false
   where "default"
     and id <> p_company_id;

  update public.companies
     set "default" = true
   where id = p_company_id
     and not "default";
end;
$$;

revoke execute on function public.set_default_company(uuid) from public, anon;
grant  execute on function public.set_default_company(uuid) to authenticated;
```

2. Replace `supabase/seeds/02_companies.sql` in full:

```sql
-- Local development seed: companies and subcontractor links. NEVER run against a hosted project.

-- Reference data: the companies we operate under, each with its pill colour (0029_color_motifs.sql).
-- Safe to run more than once: a re-run resets the colours, default flag, and who works for whom.
-- Fixed ids: each company's invoice template assets in Storage are in a folder named by its id.
-- Inserting a company creates its empty company_billing_details row (0068); the invoice email and GST
-- rate are set in 22_company_billing_details.sql.
-- Clear any existing default first so re-running never trips companies_single_default_idx mid-statement.
update public.companies set "default" = false where "default";

insert into public.companies (id, name, color_motif, "default") values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', true),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', false),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', false)
on conflict (name) do update
  set color_motif = excluded.color_motif,
      "default" = excluded."default";

-- The Tidy Team works as a subcontractor for Maids in Pink and Diamond MIP.
-- Re-running resets the seeded links to these exact two relationships.
delete from public.company_subcontractors
 where company_id in (
   'b0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000003',
   'b0000000-0000-0000-0000-000000000004'
 )
 or subcontractor_id in (
   'b0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-000000000003',
   'b0000000-0000-0000-0000-000000000004'
 );

insert into public.company_subcontractors (company_id, subcontractor_id) values
  ('b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001')
on conflict (company_id, subcontractor_id) do nothing;
```

#### Step 3. Update pgTAP tests for `company_subcontractors`, `companies.default`, seed, `assign_subcontractor_company`, and `save_company`

1. Replace `supabase/tests/database/companies_works_for_seed.test.sql` in full:

```sql
-- pgTAP: the seeded companies, default flag, and who works for whom. Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies p on p.id = cs.company_id
     join public.companies s on s.id = cs.subcontractor_id
    where s.name = 'The Tidy Team'
      and p.name in ('Maids in Pink', 'Diamond MIP')),
  2::bigint,
  'The Tidy Team works for Maids in Pink and Diamond MIP'
);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies p on p.id = cs.company_id
    where p.name = 'The Tidy Team'),
  0::bigint,
  'The Tidy Team has no subcontractors'
);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies s on s.id = cs.subcontractor_id
    where s.name in ('Maids in Pink', 'Diamond MIP')),
  0::bigint,
  'Maids in Pink and Diamond MIP do not work for any company'
);

select is(
  (select count(*) from public.company_subcontractors),
  2::bigint,
  'those two links are the only subcontractor relationships in the seed'
);

select is(
  (select "default" from public.companies where name = 'The Tidy Team'),
  true,
  'The Tidy Team is marked default = true'
);

select is(
  (select count(*) from public.companies where "default" = false and name in ('Maids in Pink', 'Diamond MIP')),
  2::bigint,
  'Maids in Pink and Diamond MIP are marked default = false'
);

select * from finish();
rollback;
```

1b. Update `supabase/tests/database/companies.test.sql` to verify the `companies.default` trigger and `set_default_company`:
   Find `select plan(15);` at line 5 and replace with `select plan(24);`.
   Find lines `130-135`:
   ```sql
     'the admin delete took effect'
   );
   reset role;

   select * from finish();
   rollback;
   ```
   and replace with:
   ```sql
     'the admin delete took effect'
   );
   reset role;

   -- 16-18: companies.default defaults to false, trigger blocks a second default = true, multiple false allowed.
   select is(
     (select "default" from public.companies where name = 'Test Co A'),
     false,
     'a newly inserted company has default = false'
   );
   select throws_ok(
     $$update public.companies set "default" = true where name = 'Test Co A'$$,
     '23514',
     null,
     'trigger rejects setting a second company as default'
   );
   select lives_ok(
     $$insert into public.companies (name, "default") values ('Test Co D', false)$$,
     'multiple companies can have default = false'
   );

   -- 19-20: anon and User cannot call set_default_company.
   set local role anon;
   select throws_ok(
     $$select public.set_default_company((select id from public.companies where name = 'Test Co A'))$$,
     '42501', null, 'anon cannot call set_default_company'
   );
   reset role;

   set local role authenticated;
   select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-0000-0000-00000000000a","role":"authenticated"}', true);
   select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-00000000000a', true);
   select throws_ok(
     $$select public.set_default_company((select id from public.companies where name = 'Test Co A'))$$,
     '42501', null, 'a User cannot call set_default_company'
   );
   reset role;

   -- 21-24: Admin switches default atomically; null and unknown id are rejected.
   set local role authenticated;
   select set_config('request.jwt.claims', '{"sub":"cccccccc-1111-0000-0000-00000000000c","role":"authenticated"}', true);
   select set_config('request.jwt.claim.sub', 'cccccccc-1111-0000-0000-00000000000c', true);
   select lives_ok(
     $$select public.set_default_company((select id from public.companies where name = 'Test Co A'))$$,
     'an Admin can switch the default company'
   );
   select is(
     (select count(*) from public.companies where "default"),
     1::bigint,
     'still exactly one default company after switching'
   );
   select throws_ok(
     $$select public.set_default_company(null)$$,
     '22004', null, 'null company id is rejected'
   );
   select throws_ok(
     $$select public.set_default_company('00000000-0000-0000-0000-00000000dead')$$,
     '23503', null, 'unknown company id is rejected'
   );
   reset role;

   select * from finish();
   rollback;
   ```

2. Replace `supabase/tests/database/companies_works_for.test.sql` in full:

```sql
-- pgTAP: company_subcontractors table, constraints, trigger, restricted delete and RLS.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-5900-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'wf-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-5900-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'wf-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-5900-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('b9000000-0000-0000-0000-00000000000a', 'WF Parent One'),
  ('b9000000-0000-0000-0000-00000000000b', 'WF Parent Two'),
  ('b9000000-0000-0000-0000-00000000000c', 'WF Sub Co'),
  ('b9000000-0000-0000-0000-00000000000d', 'WF Leaf Co');

-- 1-2: old column gone, join table has RLS enabled.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'companies' and column_name = 'works_for_company_id'
  ),
  'companies no longer has works_for_company_id'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.company_subcontractors'::regclass),
  'company_subcontractors has RLS enabled'
);

-- 3: anon is denied.
set local role anon;
select throws_ok(
  $$select count(*) from public.company_subcontractors$$,
  '42501', null, 'anon cannot read company_subcontractors'
);
reset role;

-- 4: self-link rejected.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000c', 'b9000000-0000-0000-0000-00000000000c')$$,
  '23514', null, 'a company cannot work for itself'
);

-- 5: missing company rejected.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('00000000-0000-0000-0000-00000000dead', 'b9000000-0000-0000-0000-00000000000c')$$,
  '23503', null, 'company_id must point at a company'
);

-- 6: one subcontractor can work for two parent companies.
select lives_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id) values
    ('b9000000-0000-0000-0000-00000000000a', 'b9000000-0000-0000-0000-00000000000c'),
    ('b9000000-0000-0000-0000-00000000000b', 'b9000000-0000-0000-0000-00000000000c')$$,
  'a subcontractor can work for multiple parent companies'
);

-- 7-8: no chaining at table level.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000c', 'b9000000-0000-0000-0000-00000000000d')$$,
  '23514', null, 'a subcontractor cannot have subcontractors of its own'
);
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000d', 'b9000000-0000-0000-0000-00000000000a')$$,
  '23514', null, 'a parent company cannot work for another company'
);

-- 9: a company with subcontractors cannot be deleted.
select throws_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000a'$$,
  '23503', null, 'a company with subcontractors cannot be deleted'
);

-- Act as Alice (normal user).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-5900-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-5900-0000-0000-00000000000a', true);

-- 10-11: normal user reads links, cannot insert/delete.
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'),
  2::bigint,
  'a normal user can read company_subcontractors'
);
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000a', 'b9000000-0000-0000-0000-00000000000d')$$,
  '42501', null, 'a normal user cannot insert company_subcontractors'
);
reset role;

-- Act as Carol (admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-5900-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-5900-0000-0000-00000000000c', true);

-- 12-13: admin can unlink and delete former parent; deleting subcontractor cascades its remaining link.
select lives_ok(
  $$delete from public.company_subcontractors
    where company_id = 'b9000000-0000-0000-0000-00000000000a'
      and subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'$$,
  'an admin can remove a subcontractor link'
);
select lives_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000a'$$,
  'an admin can delete a company once it has no subcontractors'
);
select lives_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000c'$$,
  'deleting a subcontractor removes its remaining parent link via cascade'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'),
  0::bigint,
  'no orphan link remains'
);
reset role;

select * from finish();
rollback;
```

3. Replace `supabase/tests/database/assign_subcontractor_company.test.sql` in full:

```sql
-- pgTAP: assign_subcontractor_company and assign_works_for_companies.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-6100-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-6100-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-6100-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('c6100000-0000-0000-0000-000000000001', 'AS Parent'),
  ('c6100000-0000-0000-0000-000000000002', 'AS Other Parent'),
  ('c6100000-0000-0000-0000-000000000003', 'AS Child One'),
  ('c6100000-0000-0000-0000-000000000004', 'AS Child Two'),
  ('c6100000-0000-0000-0000-000000000005', 'AS Child Three');

-- 1-2: anon blocked from both RPCs.
set local role anon;
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'anon cannot execute assign_subcontractor_company'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'anon cannot execute assign_works_for_companies'
);
reset role;

-- 3-4: Alice (User) refused on both RPCs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-6100-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-6100-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'a User cannot assign subcontractors'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'a User cannot assign parent companies'
);
reset role;

-- Carol (Admin) from here on.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-6100-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-6100-0000-0000-00000000000c', true);

-- 5-6: link two children.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin links two subcontractors'
);
select is(
  (select count(*) from public.company_subcontractors where company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'both are linked to the parent'
);

-- 7-8: the same call again is a no-op.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'calling it again with the same list is not an error'
);
select is(
  (select count(*) from public.company_subcontractors where company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'and nothing changed'
);

-- 9-11: a company left out of the list is unlinked.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin replaces the list'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  0::bigint,
  'the company left out is unlinked'
);
select is(
  (select company_id from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000004'),
  'c6100000-0000-0000-0000-000000000001'::uuid,
  'the company kept is still linked'
);

-- 12-13: duplicates ignored; empty list unlinks all.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'a duplicate id in the list is fine'
);
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', '{}'::uuid[])$$,
  'an empty list unlinks every subcontractor'
);

-- 14-18: validation errors on assign_subcontractor_company.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', null::uuid[])$$,
  '22004', null, 'a NULL list is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array[null]::uuid[])$$,
  '22004', null, 'a NULL inside the list is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-0000000000ff', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23503', null, 'an unknown parent is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'an unknown subcontractor is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '23514', null, 'a company cannot be its own subcontractor'
);

-- 19-21: a subcontractor CAN work for multiple parents (both assign_subcontractor_company and assign_works_for_companies).
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000002', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  'a second parent takes AS Child Three'
);
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  'the first parent can also share AS Child Three as a subcontractor'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000005'),
  2::bigint,
  'AS Child Three now works for both parents'
);

-- 22-24: no chaining in either direction.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000002']::uuid[])$$,
  '23514', null, 'a company with subcontractors of its own is refused as a subcontractor'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000005', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23514', null, 'a subcontractor cannot have subcontractors'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000002', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '23514', null, 'a company with subcontractors cannot be assigned parents'
);

-- 25-27: assign_works_for_companies replaces parent list and unlinks removed parents.
select lives_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001', 'c6100000-0000-0000-0000-000000000002']::uuid[])$$,
  'assign_works_for_companies links multiple parents at once'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  2::bigint,
  'both parent links are recorded'
);
select lives_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', '{}'::uuid[])$$,
  'assign_works_for_companies clears all parents with empty array'
);

-- 28-29: one bad id in the list refuses the whole call without changing anything.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'a list with an unknown company is refused'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  0::bigint,
  'and the valid company in it was not linked either'
);
reset role;

select * from finish();
rollback;
```

4. In `supabase/tests/database/save_company.test.sql`:
   Find lines `126-130`:
   ```sql
   select is(
     (select works_for_company_id from public.companies where id = 'b9400000-0000-0000-0000-000000000002'),
     (select id from public.companies where name = 'Save Co Renamed'),
     'the subcontractor now works for the company'
   );
   ```
   and replace with:
   ```sql
   select is(
     (select company_id from public.company_subcontractors where subcontractor_id = 'b9400000-0000-0000-0000-000000000002'),
     (select id from public.companies where name = 'Save Co Renamed'),
     'the subcontractor now works for the company'
   );
   ```
   Also check `save_company.test.sql:7` (`select plan(21);`) and extend it to `select plan(23);` by adding tests for `p_works_for_company_ids`:
   Find lines `157-163`:
   ```sql
   -- 18: a name is required.
   select throws_ok(
     $$select public.save_company(p_name => '   ', p_email => 'hello@save.test.local')$$,
     '22004',
     null,
     'a company needs a name'
   );
   ```
   and replace with:
   ```sql
   -- 18: switching a parent company to work for another fails if subcontractors are still non-empty.
   select throws_ok(
     $$select public.save_company(
         p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
         p_name => 'Save Co Renamed', p_color_motif => 'blue', p_email => 'hello@save.test.local',
         p_works_for_company_ids => array['b9400000-0000-0000-0000-000000000002']::uuid[],
         p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
         p_address_line_1 => '1 Main Street', p_city => 'Edmonton',
         p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
     '23514',
     null,
     'a company with subcontractors cannot be assigned parents without clearing subcontractors'
   );

   -- 19: creating a subcontractor that works for two parents works in one call.
   select lives_ok(
     $$select public.save_company(
         p_name => 'Multi Sub Co', p_color_motif => 'green',
         p_works_for_company_ids => array[
           (select id from public.companies where name = 'Save Co Renamed'),
           'b0000000-0000-0000-0000-000000000003'::uuid
         ]::uuid[],
         p_email => 'multi@save.test.local', p_invoice_email => 'accounts@multi.test.local',
         p_gst_percent => 10, p_address_line_1 => '2 Main Street', p_city => 'Edmonton',
         p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
     'save_company accepts multiple works-for parent ids'
   );

   -- 20: a name is required.
   select throws_ok(
     $$select public.save_company(p_name => '   ', p_email => 'hello@save.test.local')$$,
     '22004',
     null,
     'a company needs a name'
   );
   ```
   And update `select plan(21);` at line 7 of `save_company.test.sql` to `select plan(23);` and update the comment `-- 19-21: a User cannot save.` to `-- 21-23: a User cannot save.`.

**Gate:**
```bash
pnpm exec supabase db reset --yes && pnpm db:types && pnpm test:db
```

**Expect:**
- `db reset --yes` completes without error and updates `src/types/database.types.ts` (containing `company_subcontractors`, `assign_works_for_companies`, `p_works_for_company_ids`, and no `works_for_company_id`).
- `pnpm test:db` passes every pgTAP suite including `rbac.test.sql`, `companies_works_for_seed.test.sql`, `companies_works_for.test.sql`, `assign_subcontractor_company.test.sql`, and `save_company.test.sql`.

---

### Phase 2: Companies Screen & API for Many-to-Many Relationships

#### Step 4. Update `src/types/db.ts`

In `src/types/db.ts`, find lines `11-15`:
```ts
export type Company = Tables<'companies'>
export type CompanyBillingDetails = Tables<'company_billing_details'>
// A company in the companies list, with its billing details embedded (one row per company).
export type CompanyListRow = Company & { company_billing_details?: CompanyBillingDetails | null }
```
Replace with:
```ts
export type Company = Tables<'companies'>
export type CompanySubcontractor = Tables<'company_subcontractors'>
export type CompanyBillingDetails = Tables<'company_billing_details'>
// A company in the companies list, with its billing details embedded (one row per company).
export type CompanyListRow = Company & { company_billing_details?: CompanyBillingDetails | null }
```

#### Step 5. Update `saveCompany.ts` (+ `.test.ts`) and add `assignWorksForCompanies.ts` (+ `.test.ts`)

1. Replace `src/features/companies/api/saveCompany.ts` in full:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { CompanyBillingInput } from '@/features/companies/utils/billingForm'
import type { ContactInput } from '@/features/companies/utils/contactForm'

export interface SaveCompanyInput {
  /** The company being edited, or null to add a new one. */
  companyId: string | null
  name: string
  colorMotif: string
  /** The full list of parent companies this one works for. Null leaves existing links alone. */
  worksForCompanyIds: string[] | null
  /** The company's own contact details (on companies). */
  contact: ContactInput
  /** The address and billing details (on company_billing_details). */
  billing: CompanyBillingInput
  /** The full list of subcontractors. Null leaves the subcontractors alone. */
  subcontractorIds: string[] | null
}

/**
 * Saves a company, its contact and billing details, its parent companies, and its subcontractors in
 * one call to save_company (0083), which runs as one transaction: if any part is refused, none of it
 * is saved. Returns the company id. Throws the database message when the save is refused.
 */
export async function saveCompany(
  client: AppSupabaseClient,
  input: SaveCompanyInput,
): Promise<string> {
  const { contact, billing } = input
  const { data, error } = await client.rpc('save_company', {
    p_company_id: input.companyId ?? undefined,
    p_name: input.name,
    p_color_motif: input.colorMotif,
    p_works_for_company_ids: input.worksForCompanyIds ?? undefined,
    p_email: contact.email ?? undefined,
    p_contact_no: contact.contact_no ?? undefined,
    p_messenger_link: contact.messenger_link ?? undefined,
    p_whatsapp: contact.whatsapp ?? undefined,
    p_invoice_email: billing.invoice_email ?? undefined,
    p_gst_percent: billing.gst_percent ?? undefined,
    p_address_line_1: billing.address_line_1 ?? undefined,
    p_address_line_2: billing.address_line_2 ?? undefined,
    p_city: billing.city ?? undefined,
    p_province_state: billing.province_state ?? undefined,
    p_postal_code: billing.postal_code ?? undefined,
    p_country_code: billing.country_code ?? undefined,
    p_subcontractor_ids: input.subcontractorIds ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}
```

2. Replace `src/features/companies/api/saveCompany.test.ts` in full:

```ts
import { describe, expect, it, vi } from 'vitest'
import { saveCompany, type SaveCompanyInput } from '@/features/companies/api/saveCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

function fakeClient(result: { data: string | null; error: { message: string } | null }) {
  const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<typeof result>>(() =>
    Promise.resolve(result),
  )
  return { client: { rpc } as unknown as AppSupabaseClient, rpc }
}

const CONTACT = {
  email: 'hello@tidyteam.example',
  contact_no: '+1 780 555 0201',
  messenger_link: null,
  whatsapp: null,
}

const BILLING = {
  invoice_email: 'accounts@tidyteam.example',
  gst_percent: 10,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
}

const EDIT: SaveCompanyInput = {
  companyId: 'c1',
  name: 'Edited Co',
  colorMotif: 'red',
  worksForCompanyIds: null,
  contact: CONTACT,
  billing: BILLING,
  subcontractorIds: ['b', 'a'],
}

describe('saveCompany', () => {
  it('calls save_company once with every field, and returns the company id', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await expect(saveCompany(client, EDIT)).resolves.toBe('c1')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('save_company', {
      p_company_id: 'c1',
      p_name: 'Edited Co',
      p_color_motif: 'red',
      p_email: 'hello@tidyteam.example',
      p_contact_no: '+1 780 555 0201',
      p_invoice_email: 'accounts@tidyteam.example',
      p_gst_percent: 10,
      p_address_line_1: '100 Sample Avenue NW',
      p_city: 'Edmonton',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0A1',
      p_country_code: 'CA',
      p_subcontractor_ids: ['b', 'a'],
    })
  })

  it('leaves out empty optional values and null lists, so the database default applies', async () => {
    const { client, rpc } = fakeClient({ data: 'new-id', error: null })
    await saveCompany(client, { ...EDIT, companyId: null, subcontractorIds: null })
    const args: Record<string, unknown> = rpc.mock.calls[0]?.[1] ?? {}
    expect(args.p_company_id).toBeUndefined()
    expect(args.p_works_for_company_ids).toBeUndefined()
    expect(args.p_subcontractor_ids).toBeUndefined()
    expect(args.p_address_line_2).toBeUndefined()
    expect(args.p_messenger_link).toBeUndefined()
    expect(args.p_whatsapp).toBeUndefined()
  })

  it('sends works-for parent company ids when picked', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await saveCompany(client, {
      ...EDIT,
      worksForCompanyIds: ['p1', 'p2'],
      subcontractorIds: null,
    })
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_works_for_company_ids: ['p1', 'p2'] })
  })

  it('throws the database message when the save is refused', async () => {
    const { client } = fakeClient({
      data: null,
      error: { message: 'A company cannot be its own subcontractor' },
    })
    await expect(saveCompany(client, EDIT)).rejects.toThrow(
      'A company cannot be its own subcontractor',
    )
  })
})
```

3. Create `src/features/companies/api/assignWorksForCompanies.ts` in full:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface AssignWorksForCompaniesInput {
  companyId: string
  /** The full set of parent companies this company works for. An empty list unlinks every one. */
  parentCompanyIds: string[]
}

/**
 * Calls assign_works_for_companies. Throws the database message when the user may not change
 * companies, a company is gone, or a rule is broken (a company with subcontractors, or a parent
 * that works for another company).
 */
export async function assignWorksForCompanies(
  client: AppSupabaseClient,
  { companyId, parentCompanyIds }: AssignWorksForCompaniesInput,
): Promise<void> {
  const { error } = await client.rpc('assign_works_for_companies', {
    p_company_id: companyId,
    p_parent_company_ids: parentCompanyIds,
  })
  if (error) throw new Error(error.message)
}
```

4. Create `src/features/companies/api/assignWorksForCompanies.test.ts` in full:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { assignWorksForCompanies } from '@/features/companies/api/assignWorksForCompanies'

const input = { companyId: 'c1', parentCompanyIds: ['p1', 'p2'] }

describe('assignWorksForCompanies', () => {
  it('calls the function with the company and the full list of parents', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignWorksForCompanies(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('assign_works_for_companies', {
      p_company_id: 'c1',
      p_parent_company_ids: ['p1', 'p2'],
    })
  })

  it('sends an empty list to unlink every parent company', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignWorksForCompanies(client as unknown as AppSupabaseClient, {
      companyId: 'c1',
      parentCompanyIds: [],
    })
    expect(client.rpc).toHaveBeenCalledWith('assign_works_for_companies', {
      p_company_id: 'c1',
      p_parent_company_ids: [],
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(
      assignWorksForCompanies(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('no permission')
  })
})
```

5. Create `src/features/companies/api/setDefaultCompany.ts` in full:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Atomically switches the default company via set_default_company (0084).
 * Throws the database message when the caller lacks permission or the company does not exist.
 */
export async function setDefaultCompany(
  client: AppSupabaseClient,
  companyId: string,
): Promise<void> {
  const { error } = await client.rpc('set_default_company', {
    p_company_id: companyId,
  })
  if (error) throw new Error(error.message)
}
```

6. Create `src/features/companies/api/setDefaultCompany.test.ts` in full:

```ts
import { describe, expect, it, vi } from 'vitest'
import { setDefaultCompany } from '@/features/companies/api/setDefaultCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('setDefaultCompany', () => {
  it('calls set_default_company with p_company_id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setDefaultCompany(client as unknown as AppSupabaseClient, 'c1')
    expect(client.rpc).toHaveBeenCalledWith('set_default_company', { p_company_id: 'c1' })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(setDefaultCompany(client as unknown as AppSupabaseClient, 'c1')).rejects.toThrow(
      'no permission',
    )
  })
})
```

#### Step 6. Replace `companyTree` with many-to-many helpers in `subcontractorOptions.ts`

1. Delete `src/features/companies/utils/companyTree.ts` and `src/features/companies/utils/companyTree.test.ts`:
```bash
rm src/features/companies/utils/companyTree.ts src/features/companies/utils/companyTree.test.ts
```

2. Replace `src/features/companies/utils/subcontractorOptions.ts` in full:

```ts
import type { Company, CompanySubcontractor } from '@/types/db'

/**
 * The companies that can be picked as subcontractors of `companyId`: not the company itself, and
 * not a company that has subcontractors of its own. A company that already works for other parents
 * may also work for `companyId`.
 */
export function subcontractorOptions(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): Company[] {
  const parents = new Set(links.map((link) => link.company_id))
  return companies.filter((company) => company.id !== companyId && !parents.has(company.id))
}

/**
 * The companies that `companyId` (or a new company when `companyId` is undefined) can work for:
 * not itself, and not a company that works for another company (so no two-level chains form).
 */
export function worksForOptions(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId?: string,
): Company[] {
  const subcontractors = new Set(links.map((link) => link.subcontractor_id))
  return companies.filter((company) => company.id !== companyId && !subcontractors.has(company.id))
}

/** The ids of the companies that work for `companyId`, in the order of `companies`. */
export function subcontractorIds(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): string[] {
  const ids = new Set(
    links.filter((link) => link.company_id === companyId).map((link) => link.subcontractor_id),
  )
  return companies.filter((company) => ids.has(company.id)).map((company) => company.id)
}

/** The ids of the parent companies that `companyId` works for, in the order of `companies`. */
export function worksForCompanyIds(
  companies: readonly Company[],
  links: readonly CompanySubcontractor[],
  companyId: string,
): string[] {
  const ids = new Set(
    links.filter((link) => link.subcontractor_id === companyId).map((link) => link.company_id),
  )
  return companies.filter((company) => ids.has(company.id)).map((company) => company.id)
}

/** True when both lists hold the same ids, in any order. */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join()
}
```

3. Replace `src/features/companies/utils/subcontractorOptions.test.ts` in full:

```ts
import { describe, expect, it } from 'vitest'
import type { Company, CompanySubcontractor } from '@/types/db'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
  worksForCompanyIds,
  worksForOptions,
} from '@/features/companies/utils/subcontractorOptions'

function company(id: string): Company {
  return {
    id,
    name: `Company ${id}`,
    color_motif: 'default',
    default: false,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

// me: being edited. mine: works for me. free: no links. boss: has a subcontractor (taken).
const ALL = [company('me'), company('mine'), company('free'), company('boss'), company('taken')]
const LINKS: CompanySubcontractor[] = [
  { company_id: 'me', subcontractor_id: 'mine' },
  { company_id: 'boss', subcontractor_id: 'taken' },
]

describe('subcontractorOptions', () => {
  it('offers free companies and companies that already work for other parents', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).toEqual([
      'mine',
      'free',
      'taken',
    ])
  })

  it('never offers the company itself', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).not.toContain('me')
  })

  it('does not offer a company that has subcontractors of its own', () => {
    expect(subcontractorOptions(ALL, LINKS, 'me').map((c) => c.id)).not.toContain('boss')
  })
})

describe('worksForOptions', () => {
  it('offers companies that do not work for anyone else, excluding itself', () => {
    expect(worksForOptions(ALL, LINKS, 'taken').map((c) => c.id)).toEqual(['me', 'free', 'boss'])
  })

  it('excludes subcontractors when creating a new company', () => {
    expect(worksForOptions(ALL, LINKS).map((c) => c.id)).toEqual(['me', 'free', 'boss'])
  })
})

describe('subcontractorIds & worksForCompanyIds', () => {
  it('lists subcontractors and parents in company order', () => {
    expect(subcontractorIds(ALL, LINKS, 'me')).toEqual(['mine'])
    expect(subcontractorIds(ALL, LINKS, 'free')).toEqual([])
    const shared: CompanySubcontractor[] = [
      ...LINKS,
      { company_id: 'me', subcontractor_id: 'taken' },
    ]
    expect(worksForCompanyIds(ALL, shared, 'taken')).toEqual(['me', 'boss'])
    expect(worksForCompanyIds(ALL, shared, 'me')).toEqual([])
  })
})

describe('sameIds', () => {
  it('ignores order', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true)
  })

  it('tells different lists apart', () => {
    expect(sameIds(['a'], ['a', 'b'])).toBe(false)
    expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false)
    expect(sameIds([], [])).toBe(true)
  })
})
```

#### Step 7. Update `WorksForCompanyField.tsx`, `CompanyCreate.tsx`, `CompanyEdit.tsx`, and `CompanyList.tsx`

1. Replace `src/features/companies/components/WorksForCompanyField.tsx` in full:

```tsx
import { useCallback, useMemo } from 'react'
import { Form, Select, type SelectProps } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'

interface Option {
  label: string
  value: string
  /** The company's colour, so its tag is shown in its own colour. */
  motif: string | null
}

interface Props {
  options: Option[]
  /** Hides the field (it stays in the form and keeps its value). */
  hidden?: boolean
}

// Which parent companies this one works for. The form value is a list of company ids.
// The field is shown only when the company has no subcontractors of its own.
export function WorksForCompanyField({ options, hidden }: Props) {
  // Memoised: antd's dropdown re-renders on every new render-prop, so inline functions loop.
  const motifById = useMemo(
    () => new Map(options.map((option) => [option.value, option.motif])),
    [options],
  )
  const optionRender = useCallback(
    (option: { value?: unknown; label?: unknown }) => (
      <ColorMotifTag motif={motifById.get(String(option.value))}>
        {String(option.label)}
      </ColorMotifTag>
    ),
    [motifById],
  )
  const tagRender = useCallback(
    ({ label, value, closable, onClose }: Parameters<NonNullable<SelectProps['tagRender']>>[0]) => (
      <ColorMotifTag
        motif={motifById.get(String(value))}
        closable={closable}
        onClose={onClose}
        onMouseDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {label}
      </ColorMotifTag>
    ),
    [motifById],
  )

  return (
    <Form.Item label="Works for companies" name="works_for_company_ids" hidden={hidden}>
      <Select
        mode="multiple"
        allowClear
        options={options}
        optionFilterProp="label"
        placeholder="None (not a subcontractor)"
        optionRender={optionRender}
        tagRender={tagRender}
      />
    </Form.Item>
  )
}
```

2. Replace `src/features/companies/pages/CompanyCreate.tsx` in full:

```tsx
import { useMemo, useState } from 'react'
import { useInvalidate, useList } from '@refinedev/core'
import { Create, useForm } from '@refinedev/antd'
import { Col, Form, Input, Row, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, CompanySubcontractor, TablesInsert } from '@/types/db'
import { saveCompany } from '@/features/companies/api/saveCompany'
import { BillingDetailsFields } from '@/features/companies/components/BillingDetailsFields'
import { CompanyContactFields } from '@/features/companies/components/CompanyContactFields'
import { toContactInput } from '@/features/companies/utils/contactForm'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { worksForOptions } from '@/features/companies/utils/subcontractorOptions'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { DEFAULT_COLOR_MOTIF } from '@/shared/color-motif/colorMotif'
import { supabase } from '@/shared/supabase'

interface FormValues extends TablesInsert<'companies'> {
  company_billing_details?: BillingFormValues
  works_for_company_ids?: string[]
}

export function CompanyCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps } = useForm<TablesInsert<'companies'>>({ action: 'create' })

  const { result: companiesResult } = useList<Company>({
    resource: 'companies',
    liveMode: 'off',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    liveMode: 'off',
    pagination: { mode: 'off' },
  })
  const parentOptions = useMemo(
    () =>
      worksForOptions(companiesResult.data, linksResult.data).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companiesResult.data, linksResult.data],
  )

  // The company, its billing details and any parent companies it works for are added by one
  // save_company call, as one transaction. Subcontractors are picked on the Edit page.
  async function onFinish({
    company_billing_details,
    works_for_company_ids,
    ...fields
  }: FormValues) {
    setSaving(true)
    try {
      const parentIds = works_for_company_ids ?? []
      try {
        await saveCompany(supabase, {
          companyId: null,
          name: fields.name,
          colorMotif: fields.color_motif ?? DEFAULT_COLOR_MOTIF,
          worksForCompanyIds: parentIds.length > 0 ? parentIds : null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: null,
        })
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Save failed'
        void message.error(`The company was not saved: ${reason}`)
        return
      }

      await Promise.all([
        invalidate({ resource: 'companies', invalidates: ['all'] }),
        invalidate({ resource: 'company_subcontractors', invalidates: ['all'] }),
      ])
      void message.success('Company saved')
      void navigate('/companies')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create saveButtonProps={{ ...saveButtonProps, loading: saving }}>
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values) => void onFinish(values as FormValues)}
      >
        <Row gutter={16}>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Name"
              name="name"
              rules={[
                { required: true, whitespace: true, message: 'Name is required' },
                { max: 200, message: 'Keep it under 200 characters' },
              ]}
            >
              <Input placeholder="Company name" autoFocus />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Color"
              name="color_motif"
              initialValue={DEFAULT_COLOR_MOTIF}
              rules={[{ required: true, message: 'Color is required' }]}
            >
              <ColorMotifSelect block />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <WorksForCompanyField options={parentOptions} />
          </Col>
        </Row>
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Create>
  )
}
```

3. Replace `src/features/companies/pages/CompanyEdit.tsx` in full:

```tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate, useList } from '@refinedev/core'
import { Edit, useForm } from '@refinedev/antd'
import { Col, Form, Input, Row, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, CompanyListRow, CompanySubcontractor, TablesUpdate } from '@/types/db'
import { saveCompany } from '@/features/companies/api/saveCompany'
import { BillingDetailsFields } from '@/features/companies/components/BillingDetailsFields'
import { CompanyContactFields } from '@/features/companies/components/CompanyContactFields'
import { toContactInput } from '@/features/companies/utils/contactForm'
import { SubcontractorsField } from '@/features/companies/components/SubcontractorsField'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
  worksForCompanyIds,
  worksForOptions,
} from '@/features/companies/utils/subcontractorOptions'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { supabase } from '@/shared/supabase'

/**
 * The form values: the company's columns, the billing details (saved to their own row), the
 * parent companies it works for, and the chosen subcontractors.
 */
interface FormValues extends TablesUpdate<'companies'> {
  company_billing_details?: BillingFormValues
  works_for_company_ids?: string[]
  subcontractor_ids?: string[]
}

export function CompanyEdit() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, id, form } = useForm<
    CompanyListRow,
    HttpError,
    FormValues
  >({
    action: 'edit',
    meta: { select: '*, company_billing_details(*)' },
  })
  const isLoading = query?.isLoading ?? false
  const companyId = id === undefined ? undefined : String(id)

  // Every company and relationship link, once. Both lists use liveMode: 'off' because the form
  // already watches the companies resource live; a second live subscription throws.
  const { result: companiesResult, query: listQuery } = useList<Company>({
    resource: 'companies',
    liveMode: 'off',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { result: linksResult, query: linksQuery } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    liveMode: 'off',
    pagination: { mode: 'off' },
  })
  const companies = companiesResult.data
  const links = linksResult.data
  const listsLoaded = listQuery.isSuccess && linksQuery.isSuccess

  const savedWorksForIds = useMemo(
    () => (companyId ? worksForCompanyIds(companies, links, companyId) : []),
    [companies, links, companyId],
  )
  const savedSubIds = useMemo(
    () => (companyId ? subcontractorIds(companies, links, companyId) : []),
    [companies, links, companyId],
  )
  const parentOptions = useMemo(
    () =>
      (companyId ? worksForOptions(companies, links, companyId) : []).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companies, links, companyId],
  )
  const childOptions = useMemo(
    () =>
      (companyId ? subcontractorOptions(companies, links, companyId) : []).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companies, links, companyId],
  )

  // The saved relationships, filled into the form once, when both lists and the record have loaded.
  const filled = useRef(false)
  useEffect(() => {
    if (!listsLoaded || isLoading || filled.current) return
    filled.current = true
    form.setFieldsValue({
      works_for_company_ids: savedWorksForIds,
      subcontractor_ids: savedSubIds,
    })
  }, [listsLoaded, isLoading, savedWorksForIds, savedSubIds, form])

  // A company with subcontractors cannot work for another, and the other way round.
  const worksFor = Form.useWatch('works_for_company_ids', form)
  const chosen = Form.useWatch('subcontractor_ids', form)
  const hasWorksFor = (worksFor?.length ?? 0) > 0
  const hasSubcontractors = (chosen?.length ?? 0) > 0

  async function onFinish({
    works_for_company_ids,
    subcontractor_ids,
    company_billing_details,
    ...fields
  }: FormValues) {
    if (companyId === undefined) return
    setSaving(true)
    try {
      const nextWorksFor = works_for_company_ids ?? []
      const nextSubs = subcontractor_ids ?? []
      const worksForChanged = !sameIds(nextWorksFor, savedWorksForIds)
      const subsChanged = !sameIds(nextSubs, savedSubIds)
      try {
        await saveCompany(supabase, {
          companyId,
          name: fields.name ?? '',
          colorMotif: fields.color_motif ?? '',
          worksForCompanyIds: worksForChanged ? nextWorksFor : null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: subsChanged ? nextSubs : null,
        })
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Save failed'
        void message.error(`The company was not saved: ${reason}`)
        return
      }

      await Promise.all([
        invalidate({ resource: 'companies', invalidates: ['all'] }),
        invalidate({ resource: 'company_subcontractors', invalidates: ['all'] }),
      ])
      void message.success('Company saved')
      void navigate('/companies')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !listsLoaded }}
      isLoading={isLoading}
    >
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: FormValues) => void onFinish(values)}
      >
        <Row gutter={16}>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Name"
              name="name"
              rules={[
                { required: true, whitespace: true, message: 'Name is required' },
                { max: 200, message: 'Keep it under 200 characters' },
              ]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Color"
              name="color_motif"
              rules={[{ required: true, message: 'Color is required' }]}
            >
              <ColorMotifSelect block />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6} style={hasSubcontractors ? { display: 'none' } : undefined}>
            <WorksForCompanyField options={parentOptions} hidden={hasSubcontractors} />
          </Col>
          <Col xs={24} md={12} xl={6} style={hasWorksFor ? { display: 'none' } : undefined}>
            <SubcontractorsField options={childOptions} hidden={hasWorksFor} />
          </Col>
        </Row>
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Edit>
  )
}
```

4. Replace `src/features/companies/pages/CompanyList.tsx` in full:

```tsx
import { useMemo, useState } from 'react'
import { useCan, useInvalidate, useList } from '@refinedev/core'
import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { Flex, Select, Space, Table, Tag, Typography, message } from 'antd'
import type { CompanyListRow, CompanySubcontractor } from '@/types/db'
import { setDefaultCompany } from '@/features/companies/api/setDefaultCompany'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { ContactMethods } from '@/shared/contact/ContactMethods'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { supabase } from '@/shared/supabase'

const NOT_SET = <Typography.Text type="secondary">Not set</Typography.Text>
const NONE = <Typography.Text type="secondary">None</Typography.Text>

// Every company is loaded alongside company_subcontractors so Works for and Sub-contractors
// show every many-to-many link cleanly without duplicating rows. Admin/Super Admin can switch
// the single default company from the dropdown above the table.
export function CompanyList() {
  const invalidate = useInvalidate()
  const { data: canEdit } = useCan({ resource: 'companies', action: 'edit' })
  const [switchingDefault, setSwitchingDefault] = useState(false)

  const { tableProps } = useTable<CompanyListRow>({
    syncWithLocation: true,
    pagination: { mode: 'off' },
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
    meta: { select: '*, company_billing_details(*)' },
  })
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    pagination: { mode: 'off' },
  })

  const companies = useMemo(() => tableProps.dataSource ?? [], [tableProps.dataSource])
  const defaultCompany = useMemo(
    () => companies.find((company) => company.default),
    [companies],
  )

  const handleDefaultChange = async (companyId: string) => {
    if (companyId === defaultCompany?.id) return
    setSwitchingDefault(true)
    try {
      await setDefaultCompany(supabase, companyId)
      await invalidate({ resource: 'companies', invalidates: ['all'] })
      void message.success('Default company updated')
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Update failed'
      void message.error(`Could not switch default company: ${reason}`)
    } finally {
      setSwitchingDefault(false)
    }
  }

  const { parentsBySubId, subsByParentId } = useMemo(() => {
    const byId = new Map(companies.map((c) => [c.id, c]))
    const parents = new Map<string, CompanyListRow[]>()
    const subs = new Map<string, CompanyListRow[]>()
    for (const link of linksResult.data) {
      const parent = byId.get(link.company_id)
      const sub = byId.get(link.subcontractor_id)
      if (parent && sub) {
        const parentList = parents.get(sub.id) ?? []
        parentList.push(parent)
        parents.set(sub.id, parentList)

        const subList = subs.get(parent.id) ?? []
        subList.push(sub)
        subs.set(parent.id, subList)
      }
    }
    for (const list of parents.values()) list.sort((a, b) => a.name.localeCompare(b.name))
    for (const list of subs.values()) list.sort((a, b) => a.name.localeCompare(b.name))
    return { parentsBySubId: parents, subsByParentId: subs }
  }, [companies, linksResult.data])

  return (
    <List>
      <Flex align="center" gap={8} wrap style={{ marginBottom: 16 }}>
        <Typography.Text strong>Default company:</Typography.Text>
        <Select
          aria-label="Default company"
          style={{ minWidth: 220 }}
          placeholder="Pick default company"
          value={defaultCompany?.id}
          disabled={canEdit?.can !== true || switchingDefault}
          loading={switchingDefault}
          options={companies.map((company) => ({ value: company.id, label: company.name }))}
          onChange={(companyId: string) => {
            void handleDefaultChange(companyId)
          }}
        />
      </Flex>
      <Table<CompanyListRow> {...tableProps} size="small" rowKey="id">
        <Table.Column<CompanyListRow>
          dataIndex="name"
          title="Name"
          sorter
          render={(_, record) => <CompanyTag company={record} />}
        />
        <Table.Column<CompanyListRow>
          key="default"
          title="Default"
          render={(_, record) => (record.default ? <Tag color="gold">Default</Tag> : 'No')}
        />
        <Table.Column<CompanyListRow>
          key="subcontractor"
          title="Subcontractor"
          render={(_, record) =>
            (parentsBySubId.get(record.id)?.length ?? 0) > 0 ? 'Yes' : 'No'
          }
        />
        <Table.Column<CompanyListRow>
          key="works_for"
          title="Works for"
          render={(_, record) => {
            const parents = parentsBySubId.get(record.id) ?? []
            if (parents.length === 0) return NONE
            return (
              <Space size={[4, 4]} wrap>
                {parents.map((parent) => (
                  <CompanyTag key={parent.id} company={parent} />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CompanyListRow>
          key="subcontractors"
          title="Sub-contractors"
          render={(_, record) => {
            const subs = subsByParentId.get(record.id) ?? []
            if (subs.length === 0) return NONE
            return (
              <Space size={[4, 4]} wrap>
                {subs.map((sub) => (
                  <CompanyTag key={sub.id} company={sub} />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CompanyListRow>
          key="email"
          title="Email"
          render={(_, record) => record.email ?? NOT_SET}
        />
        <Table.Column<CompanyListRow>
          key="invoice_email"
          title="Invoice"
          render={(_, record) => record.company_billing_details?.invoice_email ?? NOT_SET}
        />
        <Table.Column<CompanyListRow>
          key="address"
          title="Address"
          render={(_, record) => (
            <AddressLink address={billingAddressSummary(record.company_billing_details)} />
          )}
        />
        <Table.Column<CompanyListRow>
          key="contact"
          title="Contact"
          render={(_, record) => <ContactMethods methods={record} />}
        />
        <Table.Column<CompanyListRow>
          key="gst_percent"
          title="GST Percent"
          render={(_, record) => {
            const gst = record.company_billing_details?.gst_percent
            return gst == null ? NOT_SET : `${String(gst)}%`
          }}
        />
        <Table.Column<CompanyListRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              <DeleteButton hideText size="small" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
```

#### Step 8. Update Companies page unit tests (`CompanyList.test.tsx`, `CompanyForms.test.tsx`, `CompanyEdit.test.tsx`)

1. Replace `src/features/companies/pages/CompanyList.test.tsx` in full:

```tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyList } from '@/features/companies/pages/CompanyList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { Company, CompanyListRow, CompanySubcontractor } from '@/types/db'

const useTable = vi.fn()
const mocks = vi.hoisted(() => ({
  setDefaultCompany: vi.fn(),
  invalidate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))
const state = vi.hoisted((): { links: CompanySubcontractor[]; canEdit: boolean } => ({
  links: [],
  canEdit: true,
}))

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: state.links } }),
  useCan: () => ({ data: { can: state.canEdit } }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/companies/api/setDefaultCompany', () => ({
  setDefaultCompany: (...args: unknown[]) => mocks.setDefaultCompany(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { success: mocks.messageSuccess, error: mocks.messageError } }
})

function company(
  id: string,
  name: string,
  color_motif = 'default',
  isDefault = false,
): Company {
  return {
    id,
    name,
    color_motif,
    default: isDefault,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

const ROWS = [
  company('p1', 'Maids in Pink', 'magenta'),
  company('p2', 'Diamond MIP', 'blue'),
  company('s', 'The Tidy Team', 'red', true),
  company('x', 'Solo Co'),
]

function rowsAre(dataSource: Company[], links: CompanySubcontractor[] = []) {
  state.links = links
  useTable.mockReturnValue({ tableProps: { dataSource }, searchFormProps: {}, filters: [] })
}

beforeEach(() => {
  vi.clearAllMocks()
  state.canEdit = true
  mocks.setDefaultCompany.mockResolvedValue(undefined)
  mocks.invalidate.mockResolvedValue(undefined)
  rowsAre([])
})

describe('CompanyList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<CompanyList />, '/companies?current=2')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})

describe('CompanyList subcontractors', () => {
  it('asks for every company, so relationships across all companies resolve', () => {
    render(<CompanyList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: { mode: 'off' }, syncWithLocation: true }),
    )
  })

  it('shows Yes for a subcontractor working for multiple parents and shows Works for & Sub-contractors tags', () => {
    rowsAre(ROWS, [
      { company_id: 'p1', subcontractor_id: 's' },
      { company_id: 'p2', subcontractor_id: 's' },
    ])
    render(<CompanyList />)
    expect(screen.getByRole('columnheader', { name: 'Default' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Subcontractor' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Works for' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Sub-contractors' })).toBeInTheDocument()

    const tidyRow = screen.getByRole('row', { name: /The Tidy Team/ })
    expect(within(tidyRow).getByText('Default')).toBeInTheDocument()
    expect(within(tidyRow).getByText('Yes')).toBeInTheDocument()
    expect(within(tidyRow).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
    expect(within(tidyRow).getByText('Diamond MIP')).toHaveClass('ant-tag-blue')

    const maidsRow = screen.getByRole('row', { name: /Maids in Pink/ })
    expect(within(maidsRow).getAllByText('No')).toHaveLength(2)
    expect(within(maidsRow).getByText('The Tidy Team')).toHaveClass('ant-tag-red')

    const soloRow = screen.getByRole('row', { name: /Solo Co/ })
    expect(within(soloRow).getAllByText('No')).toHaveLength(2)
  })
})

describe('CompanyList default company dropdown', () => {
  it('lets an Admin switch the default company via setDefaultCompany', async () => {
    rowsAre(ROWS)
    render(<CompanyList />)
    const combobox = screen.getByRole('combobox', { name: 'Default company' })
    expect(combobox).toBeEnabled()
    await userEvent.click(combobox)
    const dropdown = document.querySelector<HTMLElement>(
      '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
    )
    if (!dropdown) throw new Error('dropdown not open')
    await userEvent.click(within(dropdown).getByText('Maids in Pink'))

    await waitFor(() => {
      expect(mocks.setDefaultCompany).toHaveBeenCalledWith({ tag: 'client' }, 'p1')
      expect(mocks.invalidate).toHaveBeenCalledWith({ resource: 'companies', invalidates: ['all'] })
      expect(mocks.messageSuccess).toHaveBeenCalledWith('Default company updated')
    })
  })

  it('disables the default company dropdown for users without edit permission', () => {
    state.canEdit = false
    rowsAre(ROWS)
    render(<CompanyList />)
    expect(screen.getByRole('combobox', { name: 'Default company' })).toBeDisabled()
  })
})

const BILLED: CompanyListRow = {
  ...company('b', 'Billed Co'),
  email: 'hello@billed.example',
  contact_no: '+1 780 555 0201',
  messenger_link: null,
  whatsapp: '+17805550201',
  company_billing_details: {
    company_id: 'b',
    invoice_email: 'accounts@billed.example',
    gst_percent: 7.5,
    address_line_1: '100 Sample Avenue NW',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
}

describe('CompanyList billing details', () => {
  it('asks for each company with its billing details embedded', () => {
    render(<CompanyList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { select: '*, company_billing_details(*)' } }),
    )
  })

  it('has Email, Invoice, Address, Contact and GST Percent columns', () => {
    render(<CompanyList />)
    for (const name of ['Email', 'Invoice', 'Address', 'Contact', 'GST Percent']) {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument()
    }
  })

  it('shows the billing values, with the address on one line', () => {
    rowsAre([BILLED])
    render(<CompanyList />)
    expect(screen.getByText('hello@billed.example')).toBeInTheDocument()
    expect(screen.getByText('accounts@billed.example')).toBeInTheDocument()
    expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('+1 780 555 0201')).toBeInTheDocument()
    expect(screen.getByText('7.5%')).toBeInTheDocument()
  })

  it('shows Not set and No address for a company with no billing details', () => {
    rowsAre([company('x', 'Solo Co')])
    render(<CompanyList />)
    expect(screen.getAllByText('Not set')).toHaveLength(3)
    expect(screen.getByText('No address')).toBeInTheDocument()
  })
})
```

2. Replace `src/features/companies/pages/CompanyForms.test.tsx` in full:

```tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCreate } from '@/features/companies/pages/CompanyCreate'
import type { Company, CompanySubcontractor } from '@/types/db'

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

const dataState = vi.hoisted((): { companies: Company[]; links: CompanySubcontractor[] } => ({
  companies: [
    {
      id: 'p1',
      name: 'Parent Co',
      color_motif: 'magenta',
      default: false,
      email: null,
      contact_no: null,
      messenger_link: null,
      whatsapp: null,
    },
    {
      id: 'p2',
      name: 'Other Co',
      color_motif: 'blue',
      default: false,
      email: null,
      contact_no: null,
      messenger_link: null,
      whatsapp: null,
    },
  ],
  links: [],
}))

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      formProps: { form },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
    }
  }
  function Page({ children, saveButtonProps }: { children: ReactNode; saveButtonProps: object }) {
    return (
      <div>
        {children}
        <button type="button" {...saveButtonProps}>
          Save
        </button>
      </div>
    )
  }
  return { useForm, Create: Page }
})
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: {
      data: resource === 'company_subcontractors' ? dataState.links : dataState.companies,
    },
  }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/companies/api/saveCompany', () => ({ saveCompany: mocks.save }))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { error: mocks.messageError, success: mocks.messageSuccess } }
})

function dropdown() {
  const element = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!element) throw new Error('the dropdown is not open')
  return element
}

async function fillRequired(name = 'Sparkle Co') {
  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), name)
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'hello@sparkle.example')
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Invoice email' }),
    'accounts@sparkle.example',
  )
  await userEvent.type(screen.getByRole('spinbutton', { name: 'GST percent' }), '10')
  await userEvent.type(screen.getByRole('textbox', { name: 'Address line 1' }), '1 Main Street')
  await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Edmonton')
  await userEvent.type(screen.getByRole('textbox', { name: 'Province or state' }), 'AB')
  await userEvent.type(screen.getByRole('textbox', { name: 'Postal code' }), 'T5J 0A1')
  await userEvent.type(screen.getByRole('textbox', { name: 'Country code' }), 'CA')
}

async function save() {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
}

vi.setConfig({ testTimeout: 20_000 })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('new-id')
  mocks.invalidate.mockResolvedValue(undefined)
})

describe('CompanyCreate', () => {
  it('saves the new company with the grey default colour when none is picked', async () => {
    render(<CompanyCreate />)
    await fillRequired()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: null,
          name: 'Sparkle Co',
          colorMotif: 'default',
          worksForCompanyIds: null,
          subcontractorIds: null,
        }),
      )
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('saves the picked colour', async () => {
    render(<CompanyCreate />)
    await fillRequired()
    await userEvent.click(screen.getByRole('combobox', { name: 'Color' }))
    await userEvent.click(within(dropdown()).getByText('Lime'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ colorMotif: 'lime' }),
      )
    })
  })

  it('saves multiple parent companies it works for', async () => {
    render(<CompanyCreate />)
    await fillRequired('Sub Co')
    await userEvent.click(screen.getByRole('combobox', { name: 'Works for companies' }))
    await userEvent.click(within(dropdown()).getByText('Parent Co'))
    await userEvent.click(within(dropdown()).getByText('Other Co'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ name: 'Sub Co', worksForCompanyIds: ['p1', 'p2'] }),
      )
    })
  })

  it('saves the contact details with the company and the billing details with the address, trimmed', async () => {
    render(<CompanyCreate />)
    await fillRequired('Bill Co')
    await userEvent.type(screen.getByRole('textbox', { name: 'WhatsApp' }), '  +17805550201 ')
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalled()
    })
    const input = mocks.save.mock.calls[0]?.[1] as {
      contact: Record<string, unknown>
      billing: Record<string, unknown>
    }
    expect(input.contact).toMatchObject({
      email: 'hello@sparkle.example',
      contact_no: null,
      whatsapp: '+17805550201',
    })
    expect(input.billing).toMatchObject({
      invoice_email: 'accounts@sparkle.example',
      gst_percent: 10,
      city: 'Edmonton',
      address_line_2: null,
    })
  })

  it('does not save and shows the required messages when the required fields are empty', async () => {
    render(<CompanyCreate />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'No Co')
    await save()
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Invoice email is required')).toBeInTheDocument()
    expect(screen.getByText('Address line 1 is required')).toBeInTheDocument()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('shows the message and stays on the page when the save is refused', async () => {
    mocks.save.mockRejectedValue(new Error('You do not have permission to add companies'))
    render(<CompanyCreate />)
    await fillRequired('No Co')
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: You do not have permission to add companies',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })
})
```

3. Replace `src/features/companies/pages/CompanyEdit.test.tsx` in full:

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyEdit } from '@/features/companies/pages/CompanyEdit'
import type { Company, CompanySubcontractor } from '@/types/db'

function company(id: string, name: string, color_motif = 'default'): Company {
  return {
    id,
    name,
    color_motif,
    default: false,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

const TREE = [
  company('c1', 'Edited Co'),
  company('b', 'Linked Co'),
  company('a', 'Free Co'),
  company('z', 'Boss Co'),
  company('w', 'Taken Co'),
]

const DEFAULT_LINKS: CompanySubcontractor[] = [
  { company_id: 'c1', subcontractor_id: 'b' },
  { company_id: 'z', subcontractor_id: 'w' },
]

const COMPLETE = {
  name: 'Edited Co',
  color_motif: 'red',
  email: 'hello@edited.example',
  company_billing_details: {
    invoice_email: 'accounts@edited.example',
    gst_percent: 10,
    address_line_1: '1 Road',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
}

function complete(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...COMPLETE, ...extra }
}

const state = vi.hoisted(
  (): { values: Record<string, unknown>; companies: Company[]; links: CompanySubcontractor[] } => ({
    values: {},
    companies: [],
    links: [],
  }),
)
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageError: vi.fn(),
  messageSuccess: vi.fn(),
}))

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      form,
      formProps: { form, initialValues: state.values },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false, data: { data: state.values } },
      id: 'c1',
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
  return { useForm, Edit }
})
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: resource === 'company_subcontractors' ? state.links : state.companies },
    query: { isSuccess: true },
  }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/companies/api/saveCompany', () => ({ saveCompany: mocks.save }))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { error: mocks.messageError, success: mocks.messageSuccess } }
})

function dropdown() {
  const element = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!element) throw new Error('the dropdown is not open')
  return element
}

async function save() {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.save.mockResolvedValue('c1')
  mocks.invalidate.mockResolvedValue(undefined)
  state.companies = TREE
  state.links = DEFAULT_LINKS
  state.values = complete()
})

describe('CompanyEdit subcontractors', () => {
  it('shows the saved subcontractors as tags', () => {
    render(<CompanyEdit />)
    expect(screen.getByText('Linked Co')).toBeInTheDocument()
  })

  it('offers companies that do not have subcontractors of their own, including shared subcontractors', async () => {
    render(<CompanyEdit />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    const list = within(dropdown())
    expect(list.getByText('Free Co')).toBeInTheDocument()
    expect(list.getByText('Linked Co')).toBeInTheDocument()
    expect(list.getByText('Taken Co')).toBeInTheDocument()
    expect(list.queryByText('Edited Co')).not.toBeInTheDocument()
    expect(list.queryByText('Boss Co')).not.toBeInTheDocument()
  })

  it('saves the company and leaves relationships alone when unchanged', async () => {
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Edited Co',
          colorMotif: 'red',
          worksForCompanyIds: null,
          subcontractorIds: null,
        }),
      )
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('sends the full list when a subcontractor is added', async () => {
    render(<CompanyEdit />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await userEvent.click(within(dropdown()).getByText('Free Co'))
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ companyId: 'c1', subcontractorIds: ['b', 'a'] }),
      )
    })
    await waitFor(() => {
      expect(mocks.invalidate).toHaveBeenCalledWith({
        resource: 'companies',
        invalidates: ['all'],
      })
      expect(mocks.invalidate).toHaveBeenCalledWith({
        resource: 'company_subcontractors',
        invalidates: ['all'],
      })
      expect(mocks.navigate).toHaveBeenCalledWith('/companies')
    })
  })

  it('sends an empty list when every subcontractor is removed', async () => {
    render(<CompanyEdit />)
    const remove = document.querySelector('.ant-tag-close-icon')
    if (!remove) throw new Error('the tag has no close button')
    fireEvent.click(remove)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ companyId: 'c1', subcontractorIds: [] }),
      )
    })
  })

  it('keeps the selection and shows the message when the save is refused, and does not navigate', async () => {
    mocks.save.mockRejectedValue(new Error('A company in this list has subcontractors of its own'))
    render(<CompanyEdit />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Sub-contractors' }))
    await userEvent.click(within(dropdown()).getByText('Free Co'))
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: A company in this list has subcontractors of its own',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getAllByText('Linked Co').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Free Co').length).toBeGreaterThan(0)
  })
})

describe('CompanyEdit works for and subcontractors exclude each other', () => {
  it('hides the subcontractor field when the company works for other companies', async () => {
    state.links = [
      { company_id: 'z', subcontractor_id: 'c1' },
      { company_id: 'a', subcontractor_id: 'c1' },
    ]
    render(<CompanyEdit />)
    expect(await screen.findByText('Boss Co')).toBeInTheDocument()
    expect(screen.getByText('Free Co')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Sub-contractors' })).not.toBeInTheDocument()
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ worksForCompanyIds: null, subcontractorIds: null }),
      )
    })
  })

  it('hides Works for companies when the company has subcontractors', async () => {
    render(<CompanyEdit />)
    expect(await screen.findByText('Linked Co')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Works for companies' })).not.toBeInTheDocument()
  })

  it('shows the subcontractor tags in the colour of each company', () => {
    state.companies = TREE.map((c) => (c.id === 'b' ? { ...c, color_motif: 'red' } : c))
    render(<CompanyEdit />)
    expect(screen.getByText('Linked Co').closest('.ant-tag')).toHaveClass('ant-tag-red')
  })

  it('clears Works for companies and sends empty array', async () => {
    state.companies = [company('c1', 'Sub Co'), company('a', 'Parent Co')]
    state.links = [{ company_id: 'a', subcontractor_id: 'c1' }]
    state.values = complete({ name: 'Sub Co' })
    render(<CompanyEdit />)
    expect(await screen.findByText('Parent Co')).toBeInTheDocument()
    const remove = document.querySelector('.ant-tag-close-icon')
    if (!remove) throw new Error('the tag has no close button')
    fireEvent.click(remove)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({
          companyId: 'c1',
          name: 'Sub Co',
          colorMotif: 'red',
          worksForCompanyIds: [],
        }),
      )
    })
  })
})

describe('CompanyEdit contact and billing details', () => {
  it('shows the contact and billing fields', () => {
    render(<CompanyEdit />)
    for (const label of [
      'Email',
      'Contact number',
      'Invoice email',
      'GST percent',
      'Address line 1',
      'Province or state',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
  })

  it('saves the contact details to the company and the billing details to the billing row, trimmed', async () => {
    state.values = complete({
      email: '  hello@edited.example ',
      contact_no: '   ',
      company_billing_details: {
        ...COMPLETE.company_billing_details,
        invoice_email: '  accounts@edited.example ',
        city: 'Edmonton',
      },
    })
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalled()
    })
    expect(mocks.save).toHaveBeenCalledTimes(1)
    const input = mocks.save.mock.calls[0]?.[1] as {
      contact: Record<string, unknown>
      billing: Record<string, unknown>
    }
    expect(input.contact).toMatchObject({ email: 'hello@edited.example', contact_no: null })
    expect(input.billing).toMatchObject({
      invoice_email: 'accounts@edited.example',
      city: 'Edmonton',
      address_line_2: null,
    })
  })

  it('does not save and shows the required messages when the email and billing fields are empty', async () => {
    state.values = { name: 'Edited Co', color_motif: 'red' }
    render(<CompanyEdit />)
    await save()
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Invoice email is required')).toBeInTheDocument()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('shows the message and does not navigate when the save is refused', async () => {
    mocks.save.mockRejectedValue(new Error('new row violates check constraint'))
    render(<CompanyEdit />)
    await save()
    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith(
        'The company was not saved: new row violates check constraint',
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })
})
```

**Gate (Phase 2 check — note `CleaningJobList` still references `works_for_company_id` until Phase 4; check companies tests specifically now):**
```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/companies/
```

**Expect:**
- Every test file under `src/features/companies/` passes with 0 failures.

---

### Phase 3: `profiles.company_id` (Database, Seed, Users Screen, Auth & Shared Hook)

#### Step 9. Create migration `supabase/migrations/0085_profiles_company_id.sql`

Create `supabase/migrations/0085_profiles_company_id.sql` in full:

```sql
-- 0085_profiles_company_id: which company each user profile works for.
-- Nullable so new sign-ups without a role/company still succeed. Only a Super Admin may set or
-- change company_id, via admin_update_profile (no direct column update grant for authenticated).

alter table public.profiles
  add column company_id uuid
    constraint profiles_company_id_fkey
    references public.companies (id) on delete set null;

create index profiles_company_id_idx
  on public.profiles (company_id);

drop function if exists public.admin_update_profile(uuid, text, uuid);

create function public.admin_update_profile(
  p_user_id      uuid,
  p_display_name text,
  p_role_id      uuid,
  p_company_id   uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(trim(p_display_name), '');
begin
  if not (select public.is_super_admin()) then
    raise exception 'only a Super Admin can update a user' using errcode = '42501';
  end if;

  if char_length(v_name) > 100 then
    raise exception 'display name must be 100 characters or fewer' using errcode = '22023';
  end if;

  -- A Super Admin cannot change their own role, so at least one Super Admin always exists.
  if p_user_id = (select auth.uid())
     and p_role_id is distinct from (select role_id from public.profiles where id = p_user_id) then
    raise exception 'a Super Admin cannot change their own role' using errcode = '22023';
  end if;

  update public.profiles
  set display_name = v_name,
      role_id = p_role_id,
      company_id = p_company_id
  where id = p_user_id;

  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_update_profile(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.admin_update_profile(uuid, text, uuid, uuid) to authenticated;
```

#### Step 10. Seed `profiles.company_id` in `supabase/seeds/02_companies.sql` and update pgTAP tests

1. Append the seeded `profiles.company_id` update to `supabase/seeds/02_companies.sql`:
   Find the end of `supabase/seeds/02_companies.sql`:
   ```sql
   insert into public.company_subcontractors (company_id, subcontractor_id) values
     ('b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
     ('b0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001')
   on conflict (company_id, subcontractor_id) do nothing;
   ```
   and replace with:
   ```sql
   insert into public.company_subcontractors (company_id, subcontractor_id) values
     ('b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
     ('b0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001')
   on conflict (company_id, subcontractor_id) do nothing;

   -- The seeded test accounts (01_users.sql) work for The Tidy Team.
   update public.profiles
      set company_id = 'b0000000-0000-0000-0000-000000000001'
    where id in (
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222',
      '33333333-3333-3333-3333-333333333333'
    );
   ```

2. Update `supabase/tests/database/seed.test.sql` to also verify the seeded profiles have `company_id = The Tidy Team`:
   Find `select plan(5);` at line 4 of `supabase/tests/database/seed.test.sql` and replace with `select plan(6);`.
   Find lines `41-48` of `supabase/tests/database/seed.test.sql`:
   ```sql
   select is(
     (select count(*) from public.companies),
     3::bigint,
     'seeding twice creates no duplicate companies'
   );

   select * from finish();
   rollback;
   ```
   and replace with:
   ```sql
   select is(
     (select count(*) from public.companies),
     3::bigint,
     'seeding twice creates no duplicate companies'
   );

   select is(
     (select count(*) from public.profiles
       where id in (
         '11111111-1111-1111-1111-111111111111',
         '22222222-2222-2222-2222-222222222222',
         '33333333-3333-3333-3333-333333333333'
       )
         and company_id = 'b0000000-0000-0000-0000-000000000001'),
     3::bigint,
     'seeded profiles work for The Tidy Team'
   );

   select * from finish();
   rollback;
   ```

3. Update `supabase/tests/database/user_admin.test.sql`:
   Find `select plan(18);` at line 5 and replace with `select plan(24);`.
   Find lines `140-149`:
   ```sql
   select throws_ok(
     $$select public.admin_update_profile('aaaaaaaa-0000-0000-0000-00000000000a', 'Alice', '99999999-9999-9999-9999-999999999999')$$,
     '23503',
     null,
     'an unknown role is rejected'
   );
   reset role;

   select * from finish();
   rollback;
   ```
   and replace with:
   ```sql
   select throws_ok(
     $$select public.admin_update_profile('aaaaaaaa-0000-0000-0000-00000000000a', 'Alice', '99999999-9999-9999-9999-999999999999')$$,
     '23503',
     null,
     'an unknown role is rejected'
   );

   -- 19-22: Super Admin sets and clears company_id (including on own profile); unknown company rejected.
   select lives_ok(
     $$select public.admin_update_profile('aaaaaaaa-0000-0000-0000-00000000000a', 'Alice', '30000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003')$$,
     'a Super Admin can set a user company_id'
   );
   select is(
     (select company_id from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
     'b0000000-0000-0000-0000-000000000003'::uuid,
     'the company_id was updated'
   );
   select lives_ok(
     $$select public.admin_update_profile('dddddddd-0000-0000-0000-00000000000d', 'Sam Renamed', '30000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000004')$$,
     'a Super Admin can change their own company_id'
   );
   select throws_ok(
     $$select public.admin_update_profile('aaaaaaaa-0000-0000-0000-00000000000a', 'Alice', '30000000-0000-0000-0000-000000000002', '99999999-9999-9999-9999-999999999999')$$,
     '23503',
     null,
     'an unknown company_id is rejected'
   );
   reset role;

   -- 23-24: a normal User and an Admin cannot write company_id directly.
   set local role authenticated;
   select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
   select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
   select throws_ok(
     $$update public.profiles set company_id = 'b0000000-0000-0000-0000-000000000001' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
     '42501',
     null,
     'a User cannot write company_id directly'
   );
   select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
   select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
   select throws_ok(
     $$update public.profiles set company_id = 'b0000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c'$$,
     '42501',
     null,
     'an Admin cannot write company_id directly'
   );
   reset role;

   select * from finish();
   rollback;
   ```

**Gate:**
```bash
pnpm exec supabase db reset --yes && pnpm db:types && pnpm test:db
```

**Expect:**
- `db reset --yes` succeeds; `src/types/database.types.ts` includes `company_id: string | null` on `profiles` and `p_company_id?: string` on `admin_update_profile`.
- `pnpm test:db` passes all pgTAP tests including `seed.test.sql` and `user_admin.test.sql`.

#### Step 11. Auth identity, `useUserCompany` hook, and Users UI (`UserList`, `UserEdit`, `updateUserProfile`)

1. Update `src/types/db.ts`:
   Find line `29-30`:
   ```ts
   export type Profile = Tables<'profiles'>
   export type UserRow = Profile & { roles: { name: string } | null }
   ```
   and replace with:
   ```ts
   export type Profile = Tables<'profiles'>
   export type UserRow = Profile & {
     roles: { name: string } | null
     companies?: { name: string; color_motif: string } | null
   }
   ```

2. Update `src/app/providers/authProvider.ts`:
   Find lines `22-28`:
   ```ts
   export interface IdentityInfo {
     id: string
     email: string | undefined
     name: string | undefined
     role: string | null
     roleId: string | null
   }
   ```
   and replace with:
   ```ts
   export interface IdentityInfo {
     id: string
     email: string | undefined
     name: string | undefined
     role: string | null
     roleId: string | null
     companyId: string | null
   }
   ```
   Find lines `47-62`:
   ```ts
     const { data: profile } = await supabase
       .from('profiles')
       .select('display_name, role_id, roles(name)')
       .eq('id', user.id)
       .maybeSingle()

     const displayName = profile?.display_name.trim() ?? ''
     return {
       id: user.id,
       email: user.email,
       name: displayName === '' ? user.email : displayName,
       // No role (a new sign-up, or a profile that did not load) stays "no role": it never falls back to User.
       role: profile?.roles?.name ?? null,
       roleId: profile?.role_id ?? null,
     }
   ```
   and replace with:
   ```ts
     const { data: profile } = await supabase
       .from('profiles')
       .select('display_name, role_id, company_id, roles(name)')
       .eq('id', user.id)
       .maybeSingle()

     const displayName = profile?.display_name.trim() ?? ''
     return {
       id: user.id,
       email: user.email,
       name: displayName === '' ? user.email : displayName,
       // No role (a new sign-up, or a profile that did not load) stays "no role": it never falls back to User.
       role: profile?.roles?.name ?? null,
       roleId: profile?.role_id ?? null,
       companyId: profile?.company_id ?? null,
     }
   ```

3. Update `src/app/providers/authProvider.test.ts`:
   Find lines `84-126`:
   ```ts
       maybeSingle.mockResolvedValue({
         data: {
           display_name: 'Ada',
           role_id: '30000000-0000-0000-0000-000000000001',
           roles: { name: 'Admin' },
         },
         error: null,
       })
       const id = await authProvider.getIdentity()
       expect(id).toEqual({
         id: 'u1',
         email: 'u@b.co',
         name: 'Ada',
         role: 'Admin',
         roleId: '30000000-0000-0000-0000-000000000001',
       })
     })

     it('getIdentity reports no role for a profile without one', async () => {
       auth.getUser.mockResolvedValue({
         data: { user: { id: 'u2', email: 'n@b.co' } },
       })
       maybeSingle.mockResolvedValue({
         data: { display_name: '', role_id: null, roles: null },
         error: null,
       })
       expect(await authProvider.getIdentity()).toEqual({
         id: 'u2',
         email: 'n@b.co',
         name: 'n@b.co',
         role: null,
         roleId: null,
       })
     })

     it('getIdentity never falls back to a role when the profile is missing', async () => {
       auth.getUser.mockResolvedValue({
         data: { user: { id: 'u3', email: 'm@b.co' } },
       })
       maybeSingle.mockResolvedValue({ data: null, error: null })
       expect(await authProvider.getIdentity()).toMatchObject({ role: null, roleId: null })
     })
   ```
   and replace with:
   ```ts
       maybeSingle.mockResolvedValue({
         data: {
           display_name: 'Ada',
           role_id: '30000000-0000-0000-0000-000000000001',
           company_id: 'b0000000-0000-0000-0000-000000000001',
           roles: { name: 'Admin' },
         },
         error: null,
       })
       const id = await authProvider.getIdentity()
       expect(id).toEqual({
         id: 'u1',
         email: 'u@b.co',
         name: 'Ada',
         role: 'Admin',
         roleId: '30000000-0000-0000-0000-000000000001',
         companyId: 'b0000000-0000-0000-0000-000000000001',
       })
     })

     it('getIdentity reports no role for a profile without one', async () => {
       auth.getUser.mockResolvedValue({
         data: { user: { id: 'u2', email: 'n@b.co' } },
       })
       maybeSingle.mockResolvedValue({
         data: { display_name: '', role_id: null, company_id: null, roles: null },
         error: null,
       })
       expect(await authProvider.getIdentity()).toEqual({
         id: 'u2',
         email: 'n@b.co',
         name: 'n@b.co',
         role: null,
         roleId: null,
         companyId: null,
       })
     })

     it('getIdentity never falls back to a role when the profile is missing', async () => {
       auth.getUser.mockResolvedValue({
         data: { user: { id: 'u3', email: 'm@b.co' } },
       })
       maybeSingle.mockResolvedValue({ data: null, error: null })
       expect(await authProvider.getIdentity()).toMatchObject({
         role: null,
         roleId: null,
         companyId: null,
       })
     })
   ```

4. Create `src/shared/auth/useUserCompany.ts` in full:

```ts
import { useGetIdentity, useOne } from '@refinedev/core'
import type { Profile } from '@/types/db'

/**
 * Reads profiles.company_id for the signed-in user (the company this profile works for).
 * Shares React Query's `profiles` detail cache with theme/time-zone hooks and uses liveMode: 'off'
 * so mounting it on any page never opens a duplicate realtime channel.
 */
export function useUserCompany() {
  const { data: identity } = useGetIdentity<{ id: string }>()
  const userId = identity?.id
  const { result: profile } = useOne<Profile>({
    resource: 'profiles',
    id: userId,
    liveMode: 'off',
    queryOptions: { enabled: userId !== undefined },
  })

  return {
    isLoaded: profile !== undefined,
    companyId: profile?.company_id ?? null,
  }
}
```

5. Create `src/shared/auth/useUserCompany.test.tsx` in full:

```tsx
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUserCompany } from '@/shared/auth/useUserCompany'

const useGetIdentity = vi.fn()
const useOne = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useOne: (options: unknown) => useOne(options) as unknown,
}))

describe('useUserCompany', () => {
  it('returns isLoaded false until the profile loads', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
    useOne.mockReturnValue({ result: undefined })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({ isLoaded: false, companyId: null })
    expect(useOne).toHaveBeenCalledWith(
      expect.objectContaining({ resource: 'profiles', id: 'u1', liveMode: 'off' }),
    )
  })

  it('returns the saved company_id once loaded', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
    useOne.mockReturnValue({
      result: { id: 'u1', company_id: 'b0000000-0000-0000-0000-000000000001' },
    })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({
      isLoaded: true,
      companyId: 'b0000000-0000-0000-0000-000000000001',
    })
  })
})
```

6. Replace `src/features/users/api/updateUserProfile.ts` in full:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateUserInput {
  id: string
  displayName: string
  roleId: string
  companyId: string | null
}

/** Calls the admin_update_profile function. The database rejects anyone who is not a Super Admin. */
export async function updateUserProfile(
  client: AppSupabaseClient,
  input: UpdateUserInput,
): Promise<void> {
  const { error } = await client.rpc('admin_update_profile', {
    p_user_id: input.id,
    p_display_name: input.displayName,
    p_role_id: input.roleId,
    p_company_id: input.companyId ?? undefined,
  })
  if (error) throw new Error(error.message)
}
```

7. Replace `src/features/users/api/updateUserProfile.test.ts` in full:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { updateUserProfile } from '@/features/users/api/updateUserProfile'

const input = {
  id: 'u1',
  displayName: 'Ada',
  roleId: '30000000-0000-0000-0000-000000000001',
  companyId: 'b0000000-0000-0000-0000-000000000001',
}

describe('updateUserProfile', () => {
  it('calls the admin_update_profile function with the right arguments', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await updateUserProfile(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('admin_update_profile', {
      p_user_id: 'u1',
      p_display_name: 'Ada',
      p_role_id: '30000000-0000-0000-0000-000000000001',
      p_company_id: 'b0000000-0000-0000-0000-000000000001',
    })
  })

  it('omits p_company_id when null so the database clears it via default null', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await updateUserProfile(client as unknown as AppSupabaseClient, { ...input, companyId: null })
    expect(client.rpc).toHaveBeenCalledWith('admin_update_profile', {
      p_user_id: 'u1',
      p_display_name: 'Ada',
      p_role_id: '30000000-0000-0000-0000-000000000001',
      p_company_id: undefined,
    })
  })

  it('throws the database message when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'only a Super Admin can update a user' },
      }),
    }
    await expect(updateUserProfile(client as unknown as AppSupabaseClient, input)).rejects.toThrow(
      'only a Super Admin can update a user',
    )
  })
})
```

8. Replace `src/features/users/pages/UserList.tsx` in full:

```tsx
import { EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table, Tag, Typography } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
import type { UserRow } from '@/types/db'

export function UserList() {
  const { tableProps } = useTable<UserRow>({
    resource: 'profiles',
    syncWithLocation: true,
    meta: { select: '*, roles(name), companies(name, color_motif)' },
    sorters: { initial: [{ field: 'created_at', order: 'asc' }] },
  })

  return (
    <List canCreate={false}>
      <Table {...tableProps} size="small" rowKey="id">
        <Table.Column<UserRow>
          dataIndex="display_name"
          title="Display name"
          render={(value: string) => (value === '' ? '(none)' : value)}
        />
        <Table.Column<UserRow>
          title="Role"
          render={(_, record) => (
            <Tag color={record.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}>
              {record.role_id === null ? 'No role' : (record.roles?.name ?? 'Unknown')}
            </Tag>
          )}
        />
        <Table.Column<UserRow>
          title="Company"
          render={(_, record) =>
            record.companies ? (
              <CompanyTag company={record.companies} />
            ) : (
              <Typography.Text type="secondary">None</Typography.Text>
            )
          }
        />
        <Table.Column<UserRow>
          dataIndex="created_at"
          title="Created"
          render={(value: string) => new Date(value).toLocaleString()}
          sorter
        />
        <Table.Column<UserRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
```

9. Replace `src/features/users/pages/UserEdit.tsx` in full:

```tsx
import { useState } from 'react'
import { useGetIdentity, useInvalidate, type HttpError } from '@refinedev/core'
import { Edit, useForm, useSelect } from '@refinedev/antd'
import { Form, Input, Select, message } from 'antd'
import { useNavigate } from 'react-router'
import { updateUserProfile } from '@/features/users/api/updateUserProfile'
import { supabase } from '@/shared/supabase'
import type { Company, Tables, UserRow } from '@/types/db'

interface FormValues {
  display_name: string
  role_id: string
  company_id: string | null
}

export function UserEdit() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { data: identity } = useGetIdentity<{ id: string }>()
  const [saving, setSaving] = useState(false)

  const { formProps, saveButtonProps, query, id } = useForm<UserRow, HttpError, FormValues>({
    action: 'edit',
    resource: 'profiles',
    meta: { select: '*, roles(name)' },
  })
  const { selectProps } = useSelect<Tables<'roles'>>({
    resource: 'roles',
    optionLabel: 'name',
    optionValue: 'id',
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })

  const isSelf = identity?.id === String(id)

  async function onFinish(values: FormValues) {
    if (id === undefined) return
    setSaving(true)
    try {
      await updateUserProfile(supabase, {
        id: String(id),
        displayName: values.display_name,
        roleId: values.role_id,
        companyId: values.company_id ?? null,
      })
      await invalidate({ resource: 'profiles', invalidates: ['list', 'detail'] })
      void message.success('User updated')
      void navigate('/users')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      saveButtonProps={{ ...saveButtonProps, loading: saving }}
      isLoading={query?.isLoading ?? false}
      canDelete={false}
    >
      <Form
        {...formProps}
        onFinish={(values: FormValues) => void onFinish(values)}
        layout="vertical"
      >
        <Form.Item
          label="Display name"
          name="display_name"
          rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          label="Role"
          name="role_id"
          rules={[{ required: true, message: 'Role is required' }]}
          extra={isSelf ? 'You cannot change your own role.' : undefined}
        >
          <Select {...selectProps} disabled={isSelf} />
        </Form.Item>
        <Form.Item
          label="Company"
          name="company_id"
          normalize={(value: string | undefined) => value ?? null}
        >
          <Select {...companySelectProps} allowClear placeholder="None" />
        </Form.Item>
      </Form>
    </Edit>
  )
}
```

10. Create `src/features/users/pages/UserEdit.test.tsx` in full:

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserEdit } from '@/features/users/pages/UserEdit'

const mocks = vi.hoisted(() => ({
  updateUserProfile: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

const state = vi.hoisted(() => ({
  id: 'u2',
  identityId: 'u1',
  values: {
    display_name: 'Local User',
    role_id: '30000000-0000-0000-0000-000000000002',
    company_id: 'co1' as string | null,
  },
}))

vi.mock('@refinedev/antd', () => {
  function useForm() {
    const [form] = Form.useForm()
    return {
      formProps: { form, initialValues: state.values },
      saveButtonProps: {
        onClick: () => {
          form.submit()
        },
      },
      query: { isLoading: false },
      id: state.id,
    }
  }
  function useSelect({ resource }: { resource: string }) {
    return {
      selectProps: {
        options:
          resource === 'companies'
            ? [
                { label: 'The Tidy Team', value: 'co1' },
                { label: 'Maids in Pink', value: 'co2' },
              ]
            : [
                { label: 'Admin', value: '30000000-0000-0000-0000-000000000001' },
                { label: 'User', value: '30000000-0000-0000-0000-000000000002' },
              ],
      },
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
  return { useForm, useSelect, Edit }
})
vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => ({ data: { id: state.identityId } }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/users/api/updateUserProfile', () => ({
  updateUserProfile: (...args: unknown[]) => mocks.updateUserProfile(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { success: mocks.messageSuccess, error: mocks.messageError } }
})

function dropdown() {
  const el = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!el) throw new Error('dropdown not open')
  return el
}

beforeEach(() => {
  vi.clearAllMocks()
  state.id = 'u2'
  state.identityId = 'u1'
  state.values = {
    display_name: 'Local User',
    role_id: '30000000-0000-0000-0000-000000000002',
    company_id: 'co1',
  }
  mocks.updateUserProfile.mockResolvedValue(undefined)
  mocks.invalidate.mockResolvedValue(undefined)
})

describe('UserEdit', () => {
  it('saves the chosen company_id alongside display_name and role_id', async () => {
    render(<UserEdit />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(within(dropdown()).getByText('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mocks.updateUserProfile).toHaveBeenCalledWith(
        { tag: 'client' },
        {
          id: 'u2',
          displayName: 'Local User',
          roleId: '30000000-0000-0000-0000-000000000002',
          companyId: 'co2',
        },
      )
    })
  })

  it('allows clearing company_id to null', async () => {
    render(<UserEdit />)
    const clear = document.querySelector('.ant-select-clear')
    if (!clear) throw new Error('clear button missing')
    fireEvent.mouseDown(clear)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mocks.updateUserProfile).toHaveBeenCalledWith(
        { tag: 'client' },
        expect.objectContaining({ companyId: null }),
      )
    })
  })
})
```

**Gate:**
```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/app/providers/authProvider.test.ts src/shared/auth/ src/features/users/
```

**Expect:**
- All tests in `authProvider.test.ts`, `src/shared/auth/`, and `src/features/users/` pass.

---

### Phase 4: Pre-fill `Issued by` & Relationship-Aware `Bill to` on Create Invoice

#### Step 12. Update `invoicePrefill.ts`, add `useJobInvoicePrefillOptions.ts`, and add/update their tests

1. Replace `src/shared/invoice-prefill/invoicePrefill.ts` in full:

```ts
// The values a Create invoice link may carry, so another page (Done cleaning job(s) or a client row)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, billTo, billToCompany, description, amount, lines, jobs, replaceDrafts. Never throws.
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

/** The longest item description the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500

export interface InvoicePrefillLine {
  description: string
  amount?: number
}

export interface InvoicePrefill {
  /** The company that issues the invoice (profiles.company_id or fallback). */
  issuerId?: string
  /** Whether the invoice bills a client or a company. */
  billToKind?: 'client' | 'company'
  /** Who is billed when `billToKind` is `'client'` (cleaning_jobs.client_id). */
  clientId?: string
  /** Who is billed when `billToKind` is `'company'` (e.g. a parent company we subcontract for). */
  billToCompanyId?: string
  /** Single line description (used when `lines` has at most 1 item). */
  description?: string
  /** Single line unit price (used when `lines` has at most 1 item). */
  amount?: number
  /** Multiple prefilled lines (used when invoicing multiple jobs at once). */
  lines?: InvoicePrefillLine[]
  /** Cleaning job IDs that this invoice covers (stored in invoice_cleaning_jobs on save). */
  cleaningJobIds?: string[]
  /** Draft invoice IDs to discard (void) atomically when this new invoice is saved. */
  replaceDraftIds?: string[]
  /** Optional draft invoice numbers matching `replaceDraftIds` for display in the form alert. */
  replaceDraftNumbers?: string[]
}

/** Minimal cleaning job shape needed to prefill an invoice URL and job labels. */
export interface InvoiceJobPrefillSource {
  id: string
  company_id: string
  client_id: string
  client_name?: string | null
  description: string
  rate: number
  schedule?: string
  cleaning_types: readonly { name: string }[]
}

/** A price with up to two decimals, 0 or more, at most nine digits before the point. */
function parseAmount(raw: unknown): number | undefined {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw < 1_000_000_000 ? raw : undefined
  }
  if (typeof raw !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return undefined
  return Number(raw)
}

function normalizeLine(line: InvoicePrefillLine): InvoicePrefillLine | null {
  const description = line.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
  const amount = parseAmount(line.amount)
  if (description === '' && amount === undefined) return null
  return amount === undefined ? { description } : { description, amount }
}

function parseLinesParam(raw: string | null): InvoicePrefillLine[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    const valid = parsed.flatMap((item) => {
      if (typeof item !== 'object' || item === null) return []
      const record = item as { description?: unknown; amount?: unknown }
      const description =
        typeof record.description === 'string'
          ? record.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
          : ''
      const amount = parseAmount(record.amount)
      if (description === '' && amount === undefined) return []
      return [amount === undefined ? { description } : { description, amount }]
    })
    return valid.length > 0 ? valid : undefined
  } catch {
    return undefined
  }
}

/** Writes the prefill as URL params. Empty or invalid values are left out. */
export function buildInvoicePrefillParams(prefill: InvoicePrefill): URLSearchParams {
  const params = new URLSearchParams()
  if (prefill.issuerId !== undefined && isUuid(prefill.issuerId)) {
    params.set('issuer', prefill.issuerId)
  }
  if (prefill.billToKind === 'company') {
    params.set('billTo', 'company')
    if (prefill.billToCompanyId !== undefined && isUuid(prefill.billToCompanyId)) {
      params.set('billToCompany', prefill.billToCompanyId)
    }
  } else if (prefill.clientId !== undefined && isUuid(prefill.clientId)) {
    params.set('client', prefill.clientId)
  }

  const normalizedLines = (prefill.lines ?? []).flatMap((line) => {
    const clean = normalizeLine(line)
    return clean ? [clean] : []
  })

  if (normalizedLines.length > 1) {
    params.set('lines', JSON.stringify(normalizedLines))
  } else {
    const single = normalizedLines[0]
    const description =
      (single?.description ?? prefill.description)?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
    const amount = single?.amount ?? prefill.amount
    if (description !== '') params.set('description', description)
    if (amount !== undefined && Number.isFinite(amount) && amount >= 0) {
      params.set('amount', String(amount))
    }
  }

  const jobs = [...new Set((prefill.cleaningJobIds ?? []).filter(isUuid))]
  writeList(params, 'jobs', jobs)
  const replaceDrafts = [...new Set((prefill.replaceDraftIds ?? []).filter(isUuid))]
  writeList(params, 'replaceDrafts', replaceDrafts)
  const draftNumbers = [
    ...new Set((prefill.replaceDraftNumbers ?? []).map((n) => n.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', draftNumbers)
  return params
}

/** Reads a prefill from URL params. Anything missing or invalid is left undefined. */
export function parseInvoicePrefill(params: URLSearchParams): InvoicePrefill {
  const issuer = params.get('issuer')
  const billToRaw = params.get('billTo')
  const billToKind =
    billToRaw === 'company' ? 'company' : billToRaw === 'client' ? 'client' : undefined
  const client = params.get('client')
  const billToCompany = params.get('billToCompany')
  const description = params.get('description')?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  const lines = parseLinesParam(params.get('lines'))
  const jobs = readList(params, 'jobs', isUuid)
  const replaceDrafts = readList(params, 'replaceDrafts', isUuid)
  const replaceDraftNumbers = readList(params, 'replaceDraftNumbers', (item) => item.trim() !== '')
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    billToKind,
    clientId: client !== null && isUuid(client) ? client : undefined,
    billToCompanyId: billToCompany !== null && isUuid(billToCompany) ? billToCompany : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
    lines,
    cleaningJobIds: jobs.length > 0 ? jobs : undefined,
    replaceDraftIds: replaceDrafts.length > 0 ? replaceDrafts : undefined,
    ...(replaceDraftNumbers.length > 0 ? { replaceDraftNumbers } : {}),
  }
}

/** Line description for a cleaning job: its notes, or its cleaning-type names when blank. */
export function jobInvoiceLineDescription(
  job: Pick<InvoiceJobPrefillSource, 'description' | 'cleaning_types'>,
): string {
  const notes = job.description.trim()
  if (notes !== '') return notes
  return job.cleaning_types.map((type) => type.name).join(', ')
}

export interface BuildJobInvoiceUrlOptions {
  /** The signed-in user's company (profiles.company_id), used to prefill Issued by. */
  userCompanyId?: string | null
  /** Parent company ids that `userCompanyId` works for as a subcontractor. */
  worksForCompanyIds?: readonly string[]
}

/**
 * Builds `/invoices/create?...` prefilled from one or more cleaning jobs within the same company.
 * Returns `'/invoices/create'` (or `'/invoices/create?issuer=...'` if userCompanyId is set) when
 * jobs span multiple companies. When the user's company works for the jobs' company, bills that
 * parent company; otherwise bills the client (if all jobs share one client) or leaves company blank.
 */
export function buildCreateInvoiceUrlFromJobs(
  jobs: readonly InvoiceJobPrefillSource[],
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const first = jobs[0]
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  if (!first) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameCompany = jobs.every((job) => job.company_id === first.company_id)
  if (!allSameCompany) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameClient = jobs.every((job) => job.client_id === first.client_id)
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(first.company_id))
  const issuerId = explicitNoCompany ? undefined : (userCompanyId ?? first.company_id)

  const params = buildInvoicePrefillParams({
    issuerId,
    billToKind: billParentCompany ? 'company' : allSameClient ? 'client' : 'company',
    clientId: !billParentCompany && allSameClient ? first.client_id : undefined,
    billToCompanyId: billParentCompany ? first.company_id : undefined,
    lines: jobs.map((job) => ({
      description: jobInvoiceLineDescription(job),
      amount: job.rate,
    })),
    cleaningJobIds: jobs.map((job) => job.id),
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/**
 * Builds `/invoices/create?...` for a client with no selected Done jobs (e.g. blank invoice from
 * Clients list). Bills the parent company when the user's company works for `clientCompanyId`.
 */
export function buildCreateInvoiceUrlForClient(
  clientId: string,
  clientCompanyId: string,
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(clientCompanyId))
  const params = buildInvoicePrefillParams({
    issuerId: explicitNoCompany ? undefined : (userCompanyId ?? clientCompanyId),
    billToKind: billParentCompany ? 'company' : 'client',
    clientId: billParentCompany ? undefined : clientId,
    billToCompanyId: billParentCompany ? clientCompanyId : undefined,
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/** Human-readable job labels keyed by job id for the multi-job ExistingInvoicesModal column. */
export function buildInvoiceJobLabels(
  jobs: readonly Pick<InvoiceJobPrefillSource, 'id' | 'schedule' | 'rate' | 'client_name'>[],
  timeZone: string,
): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const job of jobs) {
    const clientPart = job.client_name ? ` — ${job.client_name}` : ''
    labels[job.id] = job.schedule
      ? `${formatSchedule(job.schedule, timeZone)}${clientPart} (${formatCad(job.rate)})`
      : `${job.client_name ? `${job.client_name} ` : ''}(${formatCad(job.rate)})`
  }
  return labels
}
```

2. Replace `src/shared/invoice-prefill/invoicePrefill.test.ts` in full:

```ts
import { describe, expect, it } from 'vitest'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const MAIDS = 'b0000000-0000-0000-0000-000000000003'
const DIAMOND = 'b0000000-0000-0000-0000-000000000004'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'
const OTHER_CLIENT = 'e1000000-0000-0000-0000-000000000005'
const JOB_1 = 'e3000000-0000-0000-0000-000000000001'
const JOB_2 = 'e3000000-0000-0000-0000-000000000002'
const DRAFT_1 = 'f1000000-0000-0000-0000-000000000001'

describe('buildInvoicePrefillParams', () => {
  it('writes single-line prefill and deduplicated job ids', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: '6 hr deep clean: oven',
      amount: 150,
      cleaningJobIds: [JOB_1, JOB_2, JOB_1],
      replaceDraftIds: [DRAFT_1],
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150` +
        `&jobs=${encodeURIComponent(`${JOB_1},${JOB_2}`)}&replaceDrafts=${DRAFT_1}`,
    )
  })

  it('writes multi-line prefill as lines JSON when two or more lines are given', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
    })
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Clean 1', amount: 120 },
        { description: 'Clean 2', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
  })

  it('leaves out empty and invalid values', () => {
    expect(
      buildInvoicePrefillParams({
        issuerId: 'nope',
        clientId: '',
        description: '   ',
        cleaningJobIds: ['nope'],
        replaceDraftIds: ['nope'],
      }).toString(),
    ).toBe('')
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })
})

describe('parseInvoicePrefill', () => {
  it('reads a prefill back', () => {
    const params = new URLSearchParams(
      `issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150.5&jobs=${JOB_1},${JOB_2}&replaceDrafts=${DRAFT_1}`,
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: 'Deep clean',
      amount: 150.5,
      lines: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: [DRAFT_1],
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams(
      'issuer=nope&client=&description=%20%20&amount=abc&lines=bad&jobs=nope&replaceDrafts=nope',
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      billToKind: undefined,
      clientId: undefined,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: undefined,
      cleaningJobIds: undefined,
      replaceDraftIds: undefined,
    })
  })

  it('accepts zero and a missing amount stays undefined', () => {
    expect(parseInvoicePrefill(new URLSearchParams('amount=0')).amount).toBe(0)
    expect(parseInvoicePrefill(new URLSearchParams()).amount).toBeUndefined()
  })

  it('trims a description and drops one that is only spaces', () => {
    expect(parseInvoicePrefill(new URLSearchParams('description=+Deep+clean+')).description).toBe(
      'Deep clean',
    )
    expect(parseInvoicePrefill(new URLSearchParams('description=+++')).description).toBeUndefined()
  })
})

describe('buildCreateInvoiceUrlFromJobs & buildCreateInvoiceUrlForClient & buildInvoiceJobLabels', () => {
  it('prefills client when jobs belong to the user company and share one client', () => {
    const url = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: ISSUER,
          client_id: CLIENT,
          description: '',
          rate: 180,
          cleaning_types: [{ name: 'Deep' }],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    const params = new URLSearchParams(url.split('?')[1])
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      billToKind: undefined,
      clientId: CLIENT,
      billToCompanyId: undefined,
      description: undefined,
      amount: undefined,
      lines: [
        { description: 'Job 1', amount: 120 },
        { description: 'Deep', amount: 180 },
      ],
      cleaningJobIds: [JOB_1, JOB_2],
      replaceDraftIds: undefined,
    })
  })

  it('prefills issuer from userCompanyId and bills the parent company for single or multi-client subcontractor jobs', () => {
    const multiParentJobsUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: MAIDS,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: MAIDS,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(parseInvoicePrefill(new URLSearchParams(multiParentJobsUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: MAIDS,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })

    const singleParentJobUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: DIAMOND,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 140,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(parseInvoicePrefill(new URLSearchParams(singleParentJobUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: DIAMOND,
      clientId: undefined,
      cleaningJobIds: [JOB_1],
    })
  })

  it('leaves billToCompany unset when multiple clients of the user company are selected', () => {
    const multiClientUrl = buildCreateInvoiceUrlFromJobs(
      [
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: ISSUER,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ],
      { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS, DIAMOND] },
    )
    expect(parseInvoicePrefill(new URLSearchParams(multiClientUrl.split('?')[1]))).toMatchObject({
      issuerId: ISSUER,
      billToKind: 'company',
      billToCompanyId: undefined,
      clientId: undefined,
      cleaningJobIds: [JOB_1, JOB_2],
    })
  })

  it('keeps issuer when jobs span multiple companies', () => {
    expect(
      buildCreateInvoiceUrlFromJobs([
        {
          id: JOB_1,
          company_id: ISSUER,
          client_id: CLIENT,
          description: 'Job 1',
          rate: 120,
          cleaning_types: [],
        },
        {
          id: JOB_2,
          company_id: MAIDS,
          client_id: OTHER_CLIENT,
          description: 'Job 2',
          rate: 180,
          cleaning_types: [],
        },
      ]),
    ).toBe('/invoices/create')

    expect(
      buildCreateInvoiceUrlFromJobs(
        [
          {
            id: JOB_1,
            company_id: ISSUER,
            client_id: CLIENT,
            description: 'Job 1',
            rate: 120,
            cleaning_types: [],
          },
          {
            id: JOB_2,
            company_id: MAIDS,
            client_id: OTHER_CLIENT,
            description: 'Job 2',
            rate: 180,
            cleaning_types: [],
          },
        ],
        { userCompanyId: ISSUER, worksForCompanyIds: [MAIDS] },
      ),
    ).toBe(`/invoices/create?issuer=${ISSUER}`)
  })

  it('builds a blank client invoice URL respecting parent relationships', () => {
    expect(
      buildCreateInvoiceUrlForClient(CLIENT, ISSUER, {
        userCompanyId: ISSUER,
        worksForCompanyIds: [MAIDS],
      }),
    ).toBe(`/invoices/create?issuer=${ISSUER}&client=${CLIENT}`)

    expect(
      buildCreateInvoiceUrlForClient(CLIENT, MAIDS, {
        userCompanyId: ISSUER,
        worksForCompanyIds: [MAIDS],
      }),
    ).toBe(`/invoices/create?issuer=${ISSUER}&billTo=company&billToCompany=${MAIDS}`)
  })

  it('builds readable job labels', () => {
    const labels = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', rate: 120 }],
      'UTC',
    )
    expect(labels[JOB_1]).toContain('$120.00')

    const labelsWithClient = buildInvoiceJobLabels(
      [{ id: JOB_1, schedule: '2026-12-01T09:00:00+00:00', rate: 120, client_name: 'Xavier' }],
      'UTC',
    )
    expect(labelsWithClient[JOB_1]).toContain('Xavier')
    expect(labelsWithClient[JOB_1]).toContain('$120.00')
  })
})
```

3. Create `src/shared/invoice-prefill/useJobInvoicePrefillOptions.ts` in full:

```ts
import { useMemo } from 'react'
import { useList } from '@refinedev/core'
import { useUserCompany } from '@/shared/auth/useUserCompany'
import type { CompanySubcontractor } from '@/types/db'

/**
 * Returns the signed-in user's company (`profiles.company_id`) and the parent company IDs it
 * works for as a subcontractor, so invoice creation URLs pre-fill Issued by and Bill to.
 */
export function useJobInvoicePrefillOptions() {
  const { companyId: userCompanyId, isLoaded } = useUserCompany()
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    pagination: { mode: 'off' },
    liveMode: 'off',
    queryOptions: { enabled: Boolean(userCompanyId) },
  })

  const worksForCompanyIds = useMemo(
    () =>
      userCompanyId
        ? linksResult.data
            .filter((link) => link.subcontractor_id === userCompanyId)
            .map((link) => link.company_id)
        : [],
    [linksResult.data, userCompanyId],
  )

  return {
    isLoaded,
    userCompanyId,
    worksForCompanyIds,
  }
}
```

4. Create `src/shared/invoice-prefill/useJobInvoicePrefillOptions.test.tsx` in full:

```tsx
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'

const useUserCompany = vi.fn()
const useList = vi.fn()

vi.mock('@/shared/auth/useUserCompany', () => ({
  useUserCompany: () => useUserCompany() as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
}))

describe('useJobInvoicePrefillOptions', () => {
  it('returns the user company id and every parent company it works for', () => {
    useUserCompany.mockReturnValue({ isLoaded: true, companyId: 'tidy' })
    useList.mockReturnValue({
      result: {
        data: [
          { company_id: 'maids', subcontractor_id: 'tidy' },
          { company_id: 'diamond', subcontractor_id: 'tidy' },
          { company_id: 'other', subcontractor_id: 'someone-else' },
        ],
      },
    })

    const { result } = renderHook(() => useJobInvoicePrefillOptions())
    expect(result.current).toEqual({
      isLoaded: true,
      userCompanyId: 'tidy',
      worksForCompanyIds: ['maids', 'diamond'],
    })
  })
})
```

#### Step 13. Wire `useJobInvoicePrefillOptions` into `CleaningJobList.tsx`, `CleaningJobShow.tsx`, and `ClientList.tsx`

1. In `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
   - Find lines `77-80`:
     ```ts
     import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
     import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
     import { supabase } from '@/shared/supabase'
     ```
     Replace with:
     ```ts
     import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
     import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
     import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
     import { supabase } from '@/shared/supabase'
     ```
   - Find lines `113-116`:
     ```ts
     export function CleaningJobList() {
       const { timeZone, isLoaded } = usePreferredTimeZone()
       const invoiceCheck = useInvoiceCreationCheck()
     ```
     Replace with:
     ```ts
     export function CleaningJobList() {
       const { timeZone, isLoaded } = usePreferredTimeZone()
       const invoiceCheck = useInvoiceCreationCheck()
       const jobPrefillOptions = useJobInvoicePrefillOptions()
     ```
   - Find lines `308-312`:
     ```ts
       const selectedTotal = selectedJobs.reduce((sum, item) => sum + item.rate, 0)
       const uniqueSelectedClients = new Set(selectedJobs.map((item) => item.client_id)).size
       const needsClientWarning =
         sameCompany && uniqueSelectedClients > 1 && !selectedCompany?.works_for_company_id
     ```
     Replace with:
     ```ts
       const selectedTotal = selectedJobs.reduce((sum, item) => sum + item.rate, 0)
       const uniqueSelectedClients = new Set(selectedJobs.map((item) => item.client_id)).size
       const isParentCompanyOfUser =
         selectedCompanyId !== undefined &&
         jobPrefillOptions.worksForCompanyIds.includes(selectedCompanyId)
       const needsClientWarning = sameCompany && uniqueSelectedClients > 1 && !isParentCompanyOfUser
     ```
   - Find lines `723-729`:
     ```tsx
                           onClick={() => {
                             void invoiceCheck.checkAndProceed({
                               cleaningJobIds: [record.id],
                               createUrl: invoiceCreateUrl(record),
                               jobLabels: buildInvoiceJobLabels([record], timeZone),
                             })
                           }}
     ```
     Replace with:
     ```tsx
                           onClick={() => {
                             void invoiceCheck.checkAndProceed({
                               cleaningJobIds: [record.id],
                               createUrl: invoiceCreateUrl(record, jobPrefillOptions),
                               jobLabels: buildInvoiceJobLabels([record], timeZone),
                             })
                           }}
     ```
   - Find lines `756-762`:
     ```ts
         preferredPairs,
         query.sortBy,
         query.sortDir,
         statuses,
         timeZone,
         worksForCompany,
       ])
     ```
     Replace with:
     ```ts
         jobPrefillOptions,
         preferredPairs,
         query.sortBy,
         query.sortDir,
         statuses,
         timeZone,
         worksForCompany,
       ])
     ```
   - Find lines `799-811`:
     ```tsx
                         onClick={() => {
                           const opts = { worksForCompanyId: selectedCompany?.works_for_company_id }
                           void invoiceCheck.checkAndProceed({
                             cleaningJobIds: selectedJobIds,
                             createUrl: invoiceCreateUrl(selectedJobs, opts),
                             buildUrlForJobIds: (ids) =>
                               invoiceCreateUrl(
                                 selectedJobs.filter((item) => ids.includes(item.id)),
                                 opts,
                               ),
                             jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                           })
                         }}
     ```
     Replace with:
     ```tsx
                         onClick={() => {
                           void invoiceCheck.checkAndProceed({
                             cleaningJobIds: selectedJobIds,
                             createUrl: invoiceCreateUrl(selectedJobs, jobPrefillOptions),
                             buildUrlForJobIds: (ids) =>
                               invoiceCreateUrl(
                                 selectedJobs.filter((item) => ids.includes(item.id)),
                                 jobPrefillOptions,
                               ),
                             jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
                           })
                         }}
     ```

2. In `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:
   - Find lines `21-24`:
     ```ts
     import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
     import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
     import { AddressLink } from '@/shared/maps/AddressLink'
     ```
     Replace with:
     ```ts
     import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
     import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
     import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
     import { AddressLink } from '@/shared/maps/AddressLink'
     ```
   - Find lines `67-69`:
     ```ts
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
       const invoiceCheck = useInvoiceCreationCheck()
     ```
     Replace with:
     ```ts
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
       const invoiceCheck = useInvoiceCreationCheck()
       const jobPrefillOptions = useJobInvoicePrefillOptions()
     ```
   - Find lines `121-132`:
     ```ts
                     cleaningJobIds: [job.id],
                     createUrl: invoiceCreateUrl({
                       id: job.id,
                       company_id: job.clients.company_id,
                       client_id: job.client_id,
                       description: job.description ?? '',
                       rate: job.rate,
                       cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                         row.cleaning_types ? [row.cleaning_types] : [],
                       ),
                     }),
     ```
     Replace with:
     ```ts
                     cleaningJobIds: [job.id],
                     createUrl: invoiceCreateUrl(
                       {
                         id: job.id,
                         company_id: job.clients.company_id,
                         client_id: job.client_id,
                         description: job.description ?? '',
                         rate: job.rate,
                         cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                           row.cleaning_types ? [row.cleaning_types] : [],
                         ),
                       },
                       jobPrefillOptions,
                     ),
     ```

3. In `src/features/clients/pages/ClientList.tsx`:
   - Find lines `29-35`:
     ```ts
     import {
       buildCreateInvoiceUrlFromJobs,
       buildInvoiceJobLabels,
       buildInvoicePrefillParams,
       type InvoiceJobPrefillSource,
     } from '@/shared/invoice-prefill/invoicePrefill'
     ```
     Replace with:
     ```ts
     import {
       buildCreateInvoiceUrlForClient,
       buildCreateInvoiceUrlFromJobs,
       buildInvoiceJobLabels,
       type InvoiceJobPrefillSource,
     } from '@/shared/invoice-prefill/invoicePrefill'
     import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
     ```
   - Find lines `56-59`:
     ```ts
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
       const invoiceCheck = useInvoiceCreationCheck()
       const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
     ```
     Replace with:
     ```ts
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
       const invoiceCheck = useInvoiceCreationCheck()
       const jobPrefillOptions = useJobInvoicePrefillOptions()
       const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
     ```
   - Find lines `163-171`:
     ```ts
           const doneJobs = await fetchDoneJobsForClient(supabase, clientRow.id, clientRow.company_id)
           if (doneJobs.length === 0) {
             const params = buildInvoicePrefillParams({
               issuerId: clientRow.company_id,
               clientId: clientRow.id,
             }).toString()
             void navigate(params === '' ? '/invoices/create' : `/invoices/create?${params}`)
             return
           }
     ```
     Replace with:
     ```ts
           const doneJobs = await fetchDoneJobsForClient(supabase, clientRow.id, clientRow.company_id)
           if (doneJobs.length === 0) {
             void navigate(
               buildCreateInvoiceUrlForClient(clientRow.id, clientRow.company_id, jobPrefillOptions),
             )
             return
           }
     ```
   - Find lines `348-367`:
     ```tsx
             onCreateBlank={() => {
               if (!pickerState) return
               const params = buildInvoicePrefillParams({
                 issuerId: pickerState.client.company_id,
                 clientId: pickerState.client.id,
               }).toString()
               setPickerState(null)
               void navigate(params === '' ? '/invoices/create' : `/invoices/create?${params}`)
             }}
             onCreateForJobs={(selectedJobs) => {
               setPickerState(null)
               const selectedIds = selectedJobs.map((job) => job.id)
               void invoiceCheck.checkAndProceed({
                 cleaningJobIds: selectedIds,
                 createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs),
                 buildUrlForJobIds: (ids) =>
                   buildCreateInvoiceUrlFromJobs(selectedJobs.filter((job) => ids.includes(job.id))),
                 jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
               })
             }}
     ```
     Replace with:
     ```tsx
             onCreateBlank={() => {
               if (!pickerState) return
               const url = buildCreateInvoiceUrlForClient(
                 pickerState.client.id,
                 pickerState.client.company_id,
                 jobPrefillOptions,
               )
               setPickerState(null)
               void navigate(url)
             }}
             onCreateForJobs={(selectedJobs) => {
               setPickerState(null)
               const selectedIds = selectedJobs.map((job) => job.id)
               void invoiceCheck.checkAndProceed({
                 cleaningJobIds: selectedIds,
                 createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, jobPrefillOptions),
                 buildUrlForJobIds: (ids) =>
                   buildCreateInvoiceUrlFromJobs(
                     selectedJobs.filter((job) => ids.includes(job.id)),
                     jobPrefillOptions,
                   ),
                 jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
               })
             }}
     ```

#### Step 14. Pre-fill `Issued by` from `profiles.company_id` (with `companies.default` fallback) in `InvoiceForm.tsx`

1. In `src/features/invoices/utils/invoiceForm.ts`, remove the hardcoded `DEFAULT_ISSUER_NAME`:
   Find lines `8-10`:
   ```ts
   /** The company that issues invoices unless the user picks another one (found by name). */
   export const DEFAULT_ISSUER_NAME = 'The Tidy Team'

   ```
   Replace with empty string (`''`) so the constant is removed.

2. In `src/features/invoices/components/InvoiceForm.tsx`:
   - Find lines `35-44`:
     ```ts
     import {
       DEFAULT_INVOICE_NOTES,
       DEFAULT_INVOICE_TERMS,
       DEFAULT_ISSUER_NAME,
       toDraft,
       toSaveInput,
       type InvoiceFormValues,
       type InvoiceLineValues,
     } from '@/features/invoices/utils/invoiceForm'
     ```
     Replace with:
     ```ts
     import {
       DEFAULT_INVOICE_NOTES,
       DEFAULT_INVOICE_TERMS,
       toDraft,
       toSaveInput,
       type InvoiceFormValues,
       type InvoiceLineValues,
     } from '@/features/invoices/utils/invoiceForm'
     ```
   - Find lines `48-55`:
     ```ts
     import { errorMessage } from '@/features/invoices/utils/rpcError'
     import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
     import { billingAddressSummary } from '@/shared/company/billingAddress'
     ```
     Replace with:
     ```ts
     import { errorMessage } from '@/features/invoices/utils/rpcError'
     import { useUserCompany } from '@/shared/auth/useUserCompany'
     import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
     import { billingAddressSummary } from '@/shared/company/billingAddress'
     ```
   - Find lines `197-204`:
     ```ts
       // A new invoice is issued by The Tidy Team unless the user picks another company.
       const defaultIssuerId = companies.find((company) => company.name === DEFAULT_ISSUER_NAME)?.id
       useEffect(() => {
         if (defaultIssuerId && !form.getFieldValue('issued_by_company_id')) {
           form.setFieldValue('issued_by_company_id', defaultIssuerId)
         }
       }, [form, defaultIssuerId])
     ```
     Replace with:
     ```ts
       // A new invoice is issued by the signed-in user's company (profiles.company_id), falling back to
       // the company marked default = true only once the profile has loaded with no company assigned.
       const { companyId: profileCompanyId, isLoaded: profileCompanyLoaded } = useUserCompany()
       const fallbackIssuerId = companies.find((company) => company.default)?.id
       const defaultIssuerId = profileCompanyLoaded
         ? profileCompanyId && companies.some((company) => company.id === profileCompanyId)
           ? profileCompanyId
           : fallbackIssuerId
         : undefined
       useEffect(() => {
         if (defaultIssuerId && !form.getFieldValue('issued_by_company_id')) {
           form.setFieldValue('issued_by_company_id', defaultIssuerId)
         }
       }, [form, defaultIssuerId])
     ```

---

### Phase 5: Unit Tests, E2E Tests, Architecture Docs, and Full Gate

#### Step 15. Update component/page unit tests (`CleaningJobList.test.tsx`, `CleaningJobShow.test.tsx`, `ClientList.test.tsx`, `InvoiceForm.test.tsx`)

1. In `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:
   - Find lines `69-81`:
     ```ts
       companies: [
         {
           id: 'b0000000-0000-0000-0000-000000000001',
           name: 'The Tidy Team',
           works_for_company_id: null,
         },
         {
           id: 'b0000000-0000-0000-0000-000000000003',
           name: 'Maids in Pink',
           works_for_company_id: 'b0000000-0000-0000-0000-000000000001',
         },
       ],
     }))
     ```
     Replace with:
     ```ts
       companies: [
         {
           id: 'b0000000-0000-0000-0000-000000000001',
           name: 'The Tidy Team',
         },
         {
           id: 'b0000000-0000-0000-0000-000000000003',
           name: 'Maids in Pink',
         },
         {
           id: 'b0000000-0000-0000-0000-000000000004',
           name: 'Diamond MIP',
         },
       ],
       prefillOptions: {
         isLoaded: true,
         userCompanyId: 'b0000000-0000-0000-0000-000000000001',
         worksForCompanyIds: [
           'b0000000-0000-0000-0000-000000000003',
           'b0000000-0000-0000-0000-000000000004',
         ],
       },
     }))
     vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
       useJobInvoicePrefillOptions: () => statusMock.prefillOptions,
     }))
     ```
   - Find lines `819-880` (`allows multi-select only within the same company...`):
     Note lines `875-877` already assert `/invoices/create?issuer=${COMPANY}&billTo=company&billToCompany=${SUB_COMPANY}` where `COMPANY` is The Tidy Team (`...0001`) and `SUB_COMPANY` is Maids in Pink (`...0003`)! Rename the local variable comment or keep the test asserting that selecting multiple Maids in Pink jobs maps `issuer = The Tidy Team` and `billToCompany = Maids in Pink` without the client warning, AND verify direct Tidy Team multi-client selection shows the warning (`Selected jobs belong to different clients; you will pick who to bill on the invoice form.`).
     Find lines `873-879`:
     ```tsx
         await waitFor(() => {
           expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1, JOB_2])
           expect(screen.getByTestId('path')).toHaveTextContent(
             `/invoices/create?issuer=${COMPANY}&billTo=company&billToCompany=${SUB_COMPANY}`,
           )
         })
       })
     ```
     Replace with:
     ```tsx
         expect(
           screen.queryByText(
             'Selected jobs belong to different clients; you will pick who to bill on the invoice form.',
           ),
         ).toBeNull()
         await waitFor(() => {
           expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [JOB_1, JOB_2])
           expect(screen.getByTestId('path')).toHaveTextContent(
             `/invoices/create?issuer=${COMPANY}&billTo=company&billToCompany=${SUB_COMPANY}`,
           )
         })
       })
     ```

2. In `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:
   - Find lines `43-45`:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     ```
     Replace with:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
       useJobInvoicePrefillOptions: () => ({
         isLoaded: true,
         userCompanyId: COMPANY_ID,
         worksForCompanyIds: ['b0000000-0000-0000-0000-000000000003'],
       }),
     }))
     ```

3. In `src/features/clients/pages/ClientList.test.tsx`:
   - Find lines `20-23`:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     ```
     Replace with:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
       useJobInvoicePrefillOptions: () => ({
         isLoaded: true,
         userCompanyId: CO1,
         worksForCompanyIds: [CO2],
       }),
     }))
     ```

4. In `src/features/invoices/components/InvoiceForm.test.tsx`:
   - Find lines `42-57`:
     ```ts
     const loaded = vi.hoisted(() => {
       const state: {
         billing: unknown
         maidsBilling: unknown
         templates: unknown
         billedTemplates: Record<string, unknown> | undefined
         clientJob: unknown
       } = {
         clientJob: undefined,
         billing: undefined,
         maidsBilling: undefined,
         templates: undefined,
         billedTemplates: undefined,
       }
       return state
     })
     ```
     Replace with:
     ```ts
     const loaded = vi.hoisted(() => {
       const state: {
         billing: unknown
         maidsBilling: unknown
         templates: unknown
         billedTemplates: Record<string, unknown> | undefined
         clientJob: unknown
         userCompany: { isLoaded: boolean; companyId: string | null }
       } = {
         clientJob: undefined,
         billing: undefined,
         maidsBilling: undefined,
         templates: undefined,
         billedTemplates: undefined,
         userCompany: { isLoaded: true, companyId: 'co-tidy' },
       }
       return state
     })
     ```
   - Find lines `122-135`:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     vi.mock('@refinedev/core', () => ({
       useList: () => ({
         result: {
           data: [
             { id: MAIDS, name: 'Maids in Pink', contact_no: '780-555-0199' },
             { id: TIDY, name: 'The Tidy Team', contact_no: '403-555-0100' },
           ],
         },
       }),
       useWarnAboutChange: () => ({ warnWhen: false, setWarnWhen }),
     }))
     ```
     Replace with:
     ```ts
     vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
       usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
     }))
     vi.mock('@/shared/auth/useUserCompany', () => ({
       useUserCompany: () => loaded.userCompany,
     }))
     vi.mock('@refinedev/core', () => ({
       useList: () => ({
         result: {
           data: [
             { id: MAIDS, name: 'Maids in Pink', contact_no: '780-555-0199', default: false },
             { id: TIDY, name: 'The Tidy Team', contact_no: '403-555-0100', default: true },
           ],
         },
       }),
       useWarnAboutChange: () => ({ warnWhen: false, setWarnWhen }),
     }))
     ```
   - In `beforeEach` (around line 217), add `loaded.userCompany = { isLoaded: true, companyId: TIDY }`.
     Find lines `216-219`:
     ```ts
     beforeEach(() => {
       loaded.billing = TIDY_BILLING
       loaded.maidsBilling = MAIDS_BILLING
     ```
     Replace with:
     ```ts
     beforeEach(() => {
       loaded.userCompany = { isLoaded: true, companyId: TIDY }
       loaded.billing = TIDY_BILLING
       loaded.maidsBilling = MAIDS_BILLING
     ```
   - Add tests verifying `profiles.company_id` pre-fill behavior in `InvoiceForm.test.tsx`:
     Find lines `232-241`:
     ```ts
     describe('InvoiceForm', () => {
       it('is issued by The Tidy Team by default and shows its billing details and GST rate', async () => {
         renderForm()
         expect(await screen.findByText('The Tidy Team')).toBeInTheDocument()
         expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
         expect(screen.getByText('billing@tidyteam.example')).toBeInTheDocument()
         expect(screen.getByText('5%')).toBeInTheDocument()
         expect(await screen.findByText('Classic')).toBeInTheDocument()
       })
     ```
     Replace with:
     ```ts
     describe('InvoiceForm', () => {
       it('is issued by the profile company by default and shows its billing details and GST rate', async () => {
         renderForm()
         expect(await screen.findByText('The Tidy Team')).toBeInTheDocument()
         expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
         expect(screen.getByText('billing@tidyteam.example')).toBeInTheDocument()
         expect(screen.getByText('5%')).toBeInTheDocument()
         expect(await screen.findByText('Classic')).toBeInTheDocument()
       })

       it('pre-fills Issued by from profiles.company_id when it differs from The Tidy Team and waits for load', async () => {
         loaded.userCompany = { isLoaded: false, companyId: null }
         const view = renderForm()
         expect(screen.queryByText('The Tidy Team')).not.toBeInTheDocument()
         loaded.userCompany = { isLoaded: true, companyId: MAIDS }
         view.rerender(
           <InvoiceForm
             invoiceId={null}
             expectedUpdatedAt={null}
             initialValues={newInvoiceValues()}
           />,
         )
         expect(await screen.findByText('Maids in Pink')).toBeInTheDocument()
         expect(screen.getByText('accounts@maidsinpink.example')).toBeInTheDocument()
       })

       it('falls back to the company marked default = true when profiles.company_id is null after loading', async () => {
         loaded.userCompany = { isLoaded: true, companyId: null }
         renderForm()
         expect(await screen.findByText('The Tidy Team')).toBeInTheDocument()
       })
     ```

**Gate:**
```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm lint && pnpm typecheck
```

**Expect:**
- All Vitest tests pass (including `listsSyncWithLocation.test.ts`).
- `pnpm lint` and `pnpm typecheck` exit 0.

#### Step 16. Update E2E tests (`e2e/users.spec.ts` and `e2e/invoices.spec.ts`)

1. In `e2e/users.spec.ts`:
   Find lines `17-26`:
   ```ts
   test('a Super Admin sees Users and changes a display name', async ({ page }) => {
     await page.goto('/')
     await page.getByRole('link', { name: 'Users' }).click()
     await expect(page.getByRole('cell', { name: 'Local User', exact: true })).toBeVisible()
     try {
       await renameUser(page, 'Local User (edited)')
     } finally {
       await renameUser(page, 'Local User') // leave the seeded user as we found it
     }
   })
   ```
   Replace with:
   ```ts
   test('a Super Admin sees Users with their company and changes a display name', async ({ page }) => {
     await page.goto('/')
     await page.getByRole('link', { name: 'Users' }).click()
     const userRow = page.getByRole('row', { name: /Local User/ })
     await expect(userRow).toBeVisible()
     await expect(userRow.getByText('The Tidy Team')).toBeVisible()
     try {
       await renameUser(page, 'Local User (edited)')
     } finally {
       await renameUser(page, 'Local User') // leave the seeded user as we found it
     }
   })
   ```

2. In `e2e/invoices.spec.ts`:
   Find lines `83-86` (the end of the file):
   ```ts
     await page.getByRole('button', { name: 'Void' }).click()
     await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
     await expect(page.getByText('Void', { exact: true })).toBeVisible()
   })
   ```
   Replace with:
   ```ts
     await page.getByRole('button', { name: 'Void' }).click()
     await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
     await expect(page.getByText('Void', { exact: true })).toBeVisible()
   })

   test('selecting multiple Done jobs of a parent company prefills Issued by and Bill to Company', async ({
     page,
   }) => {
     const doneStatus = '10000000-0000-0000-0000-000000000004'
     const diamondMip = 'b0000000-0000-0000-0000-000000000004'
     await page.goto(`/cleaning-jobs?status=${doneStatus}&company=${diamondMip}`)
     const checkboxes = page.getByRole('checkbox', { name: /Select Quinn Carver job/ })
     await expect(checkboxes).toHaveCount(2)
     await checkboxes.nth(0).check()
     await checkboxes.nth(1).check()

     const bar = page.getByRole('region', { name: 'Selected jobs actions' })
     await expect(bar.getByText('2 selected')).toBeVisible()
     await bar.getByRole('button', { name: 'Create invoice' }).click()

     await expect(page).toHaveURL(/\/invoices\/create\?/)
     await expect(
       page.locator('.ant-select-selection-item', { hasText: 'The Tidy Team' }),
     ).toBeVisible()
     await expect(
       page.locator('.ant-select-selection-item', { hasText: 'Diamond MIP' }),
     ).toBeVisible()
     await expect(page.getByLabel('Item 1 description')).toHaveValue('4 hr regular clean')
     await expect(page.getByLabel('Item 2 description')).toHaveValue('3 hr regular clean: cabinets')
   })
   ```

#### Step 17. Architecture documentation (`docs/architecture/0024-Company-Subcontractors-And-Profile-Company.md`, `0006-Local-Seed-Data.md`, `AGENTS.md`)

1. Create `docs/architecture/0024-Company-Subcontractors-And-Profile-Company.md` in full:

```markdown
# 0024 Company subcontractors and profile company

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-Subcontractor-Relationship-And-Profile-Company.md`
- Date: 2026-12-21
- Status: accepted

## Decision

1. **Many-to-many company relationships (`company_subcontractors`):** `companies.works_for_company_id` (0066) was replaced in migration `0083_company_subcontractors.sql` by the join table `public.company_subcontractors (company_id, subcontractor_id)`. A subcontractor company can work for multiple parent companies (in local seed, **The Tidy Team** works for both **Maids in Pink** and **Diamond MIP**). A strict one-level hierarchy is preserved by trigger `company_subcontractors_enforce_no_chain` and RPCs `assign_subcontractor_company` / `assign_works_for_companies` / `save_company`: a company with parents cannot have subcontractors, and a company with subcontractors cannot work for another company.
2. **Default company (`companies.default`):** Migration `0084_companies_default.sql` adds `"default" boolean not null default false` to `public.companies`, enforces that at most one company can be default via trigger `companies_enforce_single_default` (`23514`) and partial unique index `companies_single_default_idx` (`where "default"`), and exposes `set_default_company(p_company_id uuid)` for atomic switching from the `Default company` dropdown on `/companies`, marking **The Tidy Team** `true` and all other companies `false` instead of hardcoding `DEFAULT_ISSUER_NAME` in the frontend.
3. **Profile company (`profiles.company_id`):** Migration `0085_profiles_company_id.sql` adds nullable `profiles.company_id` referencing `companies(id)` (`on delete set null`). Like `role_id`, it has no direct column `UPDATE` grant to `authenticated`; only a Super Admin can set or clear it via `admin_update_profile` on `/users/edit/:id`.
4. **Invoice prefill:**
   - Opening `/invoices/create` manually pre-fills `Issued by` from `profiles.company_id` (`useUserCompany`), falling back to the company with `default = true` only when `profiles.company_id` is null.
   - Creating an invoice from cleaning job(s) or a client (`src/shared/invoice-prefill/invoicePrefill.ts`) pre-fills `Issued by` from `profiles.company_id` and automatically maps `Bill to` to the job/client company (`billTo=company&billToCompany=<parent>`) whenever the signed-in user's company works for that company in `company_subcontractors`.

## Consequences

- `CompanyList` renders a flat table with `Subcontractor`, `Works for`, and `Sub-contractors` columns rather than a single-parent tree, so multi-parent subcontractors appear once with all parent tags.
- Seeded users (`admin@example.com`, `user@example.com`, `superadmin@example.com`) are assigned `company_id = The Tidy Team` in `02_companies.sql`.
```

2. Update `AGENTS.md`:
   Find line `109`:
   ```markdown
   - Build: [0023 Route code splitting](docs/architecture/0023-Route-Code-Splitting.md) (feature pages load on demand).
   ```
   Replace with:
   ```markdown
   - Companies & profiles: [0024 Company subcontractors and profile company](docs/architecture/0024-Company-Subcontractors-And-Profile-Company.md) (`company_subcontractors`, `profiles.company_id`, invoice issuer/bill-to mapping).
   - Build: [0023 Route code splitting](docs/architecture/0023-Route-Code-Splitting.md) (feature pages load on demand).
   ```

3. Update `docs/architecture/0006-Local-Seed-Data.md`:
   Find lines `23-25`:
   ```markdown
     1. `01_users.sql`: auth users and their profiles.
     2. Reference data: `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`,
   ```
   Replace with:
   ```markdown
     1. `01_users.sql`: auth users and their profiles.
     2. Reference data: `02_companies.sql` (companies, `company_subcontractors` links where The Tidy Team works for Maids in Pink and Diamond MIP, and seeded `profiles.company_id`), `03_cleaning_types.sql`, `04_cleaning_statuses.sql`,
   ```

#### Step 18. Full verification gate

```bash
pnpm format:check -- \
  supabase/migrations/0083_company_subcontractors.sql \
  supabase/migrations/0084_companies_default.sql \
  supabase/migrations/0085_profiles_company_id.sql \
  supabase/seeds/02_companies.sql \
  src/types/db.ts \
  src/app/providers/authProvider.ts \
  src/app/providers/authProvider.test.ts \
  src/shared/auth/useUserCompany.ts \
  src/shared/auth/useUserCompany.test.tsx \
  src/shared/invoice-prefill/invoicePrefill.ts \
  src/shared/invoice-prefill/invoicePrefill.test.ts \
  src/shared/invoice-prefill/useJobInvoicePrefillOptions.ts \
  src/shared/invoice-prefill/useJobInvoicePrefillOptions.test.tsx \
  src/features/companies/api/saveCompany.ts \
  src/features/companies/api/saveCompany.test.ts \
  src/features/companies/api/assignWorksForCompanies.ts \
  src/features/companies/api/assignWorksForCompanies.test.ts \
  src/features/companies/api/setDefaultCompany.ts \
  src/features/companies/api/setDefaultCompany.test.ts \
  src/features/companies/utils/subcontractorOptions.ts \
  src/features/companies/utils/subcontractorOptions.test.ts \
  src/features/companies/components/WorksForCompanyField.tsx \
  src/features/companies/pages/CompanyCreate.tsx \
  src/features/companies/pages/CompanyEdit.tsx \
  src/features/companies/pages/CompanyEdit.test.tsx \
  src/features/companies/pages/CompanyForms.test.tsx \
  src/features/companies/pages/CompanyList.tsx \
  src/features/companies/pages/CompanyList.test.tsx \
  src/features/users/api/updateUserProfile.ts \
  src/features/users/api/updateUserProfile.test.ts \
  src/features/users/pages/UserList.tsx \
  src/features/users/pages/UserEdit.tsx \
  src/features/users/pages/UserEdit.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobShow.tsx \
  src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx \
  src/features/clients/pages/ClientList.tsx \
  src/features/clients/pages/ClientList.test.tsx \
  src/features/invoices/utils/invoiceForm.ts \
  src/features/invoices/components/InvoiceForm.tsx \
  src/features/invoices/components/InvoiceForm.test.tsx \
  e2e/users.spec.ts \
  e2e/invoices.spec.ts \
  docs/architecture/0024-Company-Subcontractors-And-Profile-Company.md \
  docs/architecture/0006-Local-Seed-Data.md \
  AGENTS.md
pnpm test:all
```

(If Prettier reports formatting differences on touched files, run `pnpm exec prettier --write` only on those touched files — never on untouched files — then re-run `pnpm test:all`.)

**Expect:**
- `pnpm format:check` passes on all touched files.
- `pnpm test:all` passes completely: `lint`, `typecheck`, `vitest`, `pgTAP` (`test:db`), Deno (`test:fn`), and Playwright (`test:e2e`).

---

## Rollback

- **Database:**
  1. Restore `companies.works_for_company_id` by adding the column back, copying `select company_id from company_subcontractors where subcontractor_id = companies.id limit 1`, restoring `0067` / `0072` / `0005` function definitions, dropping `profiles.company_id`, dropping `set_default_company(uuid)`, `companies_enforce_single_default` / `companies_check_single_default()`, `companies_single_default_idx`, and `companies.default`, and dropping `company_subcontractors` (`delete from app_permissions where resource = 'company_subcontractors'`).
  2. Restore `supabase/seeds/02_companies.sql` and run `pnpm exec supabase db reset --yes && pnpm db:types`.
- **Code:** `git checkout main -- src/ supabase/ e2e/ docs/ AGENTS.md` and delete untracked new files.

---

## Conventional commits

- **Branch:** `feat/T3C-NNN-Subcontractor-Relationship-And-Profile-Company`
- **PR title:** `feat(db,web): reverse subcontractor mapping and add profile company`

Ordered commit list (stage explicit paths only; never `git add -A`):

1. `feat(db): replace works_for_company_id with company_subcontractors and default`
   - Files: `supabase/migrations/0083_company_subcontractors.sql`, `supabase/migrations/0084_companies_default.sql`, `supabase/seeds/02_companies.sql` (without the `profiles` update yet, or commit `02_companies.sql` fully in Phase 3), `src/types/database.types.ts`
   - Footer: `Refs: T3C-NNN`
2. `test(db): update company subcontractor, default, and seed pgTAP tests`
   - Files: `supabase/tests/database/companies.test.sql`, `supabase/tests/database/companies_works_for_seed.test.sql`, `supabase/tests/database/companies_works_for.test.sql`, `supabase/tests/database/assign_subcontractor_company.test.sql`, `supabase/tests/database/save_company.test.sql`
   - Footer: `Refs: T3C-NNN`
3. `feat(web): support many-to-many company relationships and default company switch`
   - Files: `src/types/db.ts`, `src/features/companies/api/saveCompany.ts`, `src/features/companies/api/assignWorksForCompanies.ts`, `src/features/companies/api/setDefaultCompany.ts`, `src/features/companies/utils/subcontractorOptions.ts`, `src/features/companies/components/WorksForCompanyField.tsx`, `src/features/companies/pages/CompanyCreate.tsx`, `src/features/companies/pages/CompanyEdit.tsx`, `src/features/companies/pages/CompanyList.tsx`, plus removals of `companyTree.ts` and `companyTree.test.ts`
   - Footer: `Refs: T3C-NNN`
4. `test(web): update companies unit tests for many-to-many links and default switch`
   - Files: `src/features/companies/api/saveCompany.test.ts`, `src/features/companies/api/assignWorksForCompanies.test.ts`, `src/features/companies/api/setDefaultCompany.test.ts`, `src/features/companies/utils/subcontractorOptions.test.ts`, `src/features/companies/pages/CompanyList.test.tsx`, `src/features/companies/pages/CompanyForms.test.tsx`, `src/features/companies/pages/CompanyEdit.test.tsx`
   - Footer: `Refs: T3C-NNN`
5. `feat(db): add profiles.company_id and admin_update_profile support`
   - Files: `supabase/migrations/0085_profiles_company_id.sql`, `supabase/seeds/02_companies.sql`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-NNN`
6. `test(db): verify profiles.company_id in seed and user_admin tests`
   - Files: `supabase/tests/database/seed.test.sql`, `supabase/tests/database/user_admin.test.sql`
   - Footer: `Refs: T3C-NNN`
7. `feat(web): add profile company to auth, hooks, and users screen`
   - Files: `src/types/db.ts`, `src/app/providers/authProvider.ts`, `src/shared/auth/useUserCompany.ts`, `src/features/users/api/updateUserProfile.ts`, `src/features/users/pages/UserList.tsx`, `src/features/users/pages/UserEdit.tsx`
   - Footer: `Refs: T3C-NNN`
8. `test(web): cover profile company in auth, hook, and users tests`
   - Files: `src/app/providers/authProvider.test.ts`, `src/shared/auth/useUserCompany.test.tsx`, `src/features/users/api/updateUserProfile.test.ts`, `src/features/users/pages/UserEdit.test.tsx`
   - Footer: `Refs: T3C-NNN`
9. `feat(web): prefill invoice issuer and bill-to from profile and company links`
   - Files: `src/shared/invoice-prefill/invoicePrefill.ts`, `src/shared/invoice-prefill/useJobInvoicePrefillOptions.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/clients/pages/ClientList.tsx`, `src/features/invoices/utils/invoiceForm.ts`, `src/features/invoices/components/InvoiceForm.tsx`
   - Footer: `Refs: T3C-NNN`
10. `test(web): cover relationship-based invoice prefill and issuer default`
    - Files: `src/shared/invoice-prefill/invoicePrefill.test.ts`, `src/shared/invoice-prefill/useJobInvoicePrefillOptions.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/clients/pages/ClientList.test.tsx`, `src/features/invoices/components/InvoiceForm.test.tsx`
    - Footer: `Refs: T3C-NNN`
11. `test(e2e): verify user company and parent-company job invoicing`
    - Files: `e2e/users.spec.ts`, `e2e/invoices.spec.ts`
    - Footer: `Refs: T3C-NNN`
12. `docs(agents): document company_subcontractors and profiles.company_id`
    - Files: `docs/architecture/0024-Company-Subcontractors-And-Profile-Company.md`, `docs/architecture/0006-Local-Seed-Data.md`, `AGENTS.md`
    - Footer: `Refs: T3C-NNN`
