# T3C-B30 Add the invoice_templates table and the company invoice email and GST rate

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

Source: sprint sheet `The Tidy Team - Digital Platforms Sprint - Sprint 2_ Nov-23-27-2026'.csv`.

- **T3C-B30** (Backend, High, needs T3C-B7): "As a finance user, I want each company to have its own invoice template, email address and GST rate, so that invoices carry the right branding and tax." Sheet acceptance: table `invoice_templates` with columns `id`, `company_id`, `template`, `invoice_email`, `gst_percent`; `company_id` is a required foreign key to `companies.id`; `template` and `invoice_email` are required text; `gst_percent` is required `numeric(5,2)` between 0 and 100; each company has at most one template (unique `company_id`), pending Q9.

**Changed by the owner in this plan:** `invoice_email` and `gst_percent` belong to the company, so they are columns of `companies`, not of `invoice_templates`. `invoice_templates` has the columns `id`, `company_id`, `template`, `draft`, `version` and `locked`, and `template` is text holding the whole invoice template as one HTML page, with its CSS in a `<style>` block inside it. Supabase Storage holds only the assets the page uses (images, fonts), in a folder named by the company's uuid. The sheet's acceptance criteria for this story should be updated to match.

`invoices.invoice_template_id` (T3C-B31, `.claude/plans/T3C-B31-Invoices-Table.md`) references this table.

## Facts (verified 2026-12-04)

1. Branch is `main`. The newest migration is `supabase/migrations/0052_get_cleaning_jobs_pets.sql`; this plan adds `0054_company_invoice_details.sql` and `0055_invoice_templates.sql`. The invoice plans use `0053` (statuses), `0054` and `0055` (this plan) and `0056` (invoices). Migrations apply in number order, so `0053` may still be unused when this plan runs; that is fine. Numbers 0013 to 0017, 0030, 0033 to 0035 and 0037 to 0039 are unused gaps, do not fill them.
2. Company ids are random (`gen_random_uuid()`), so an asset folder cannot be named in advance; the seed (T3C-S32) gives the four local companies fixed ids. `public.companies` exists (`0006_companies.sql`: `id`, `name`; `0029_color_motifs.sql` added `color_motif` with `alter table … add column`, the pattern for the new columns). Its four policies call `has_permission('companies', …)`, so Admin and Super Admin can already update a company and User cannot; there are no column-level grants. The company pages (`src/features/companies/pages/CompanyCreate.tsx`, `CompanyEdit.tsx`) type their forms with `TablesInsert<'companies'>`, and the only other use of the row type is `Company` in `src/types/db.ts`; new nullable columns are optional there, so typecheck is unaffected. No migration, seed, test or type mentions `invoice` yet.
3. Storage is enabled (`supabase/config.jsonc`, `"storage": { "enabled": true … }`, 50MiB limit) but nothing uses it yet: no bucket, no `storage.` reference in `supabase/migrations/` or `src/`. Buckets live in `storage.buckets` and files in `storage.objects`; policies on `storage.objects` can be created from a migration and may call `public.has_permission`. Direct SQL deletes from `storage.objects` and `storage.buckets` are blocked by Supabase triggers, so removing files goes through the Storage API.

- Pattern to copy: `supabase/migrations/0012_cleaning_statuses.sql` (RLS on, `revoke all` from `anon, authenticated`, explicit `grant`, four policies calling `(select public.has_permission('<table>', '<action>'))`, three `app_permissions` rows: Admin `30000000-0000-0000-0000-000000000001` and Super Admin `…0003` read and write, User `…0002` reads only). `rbac.test.sql` fails if a table has no row for a role. Foreign keys get an index, as in `0022_cleaning_jobs.sql`.
- A new sign-up has no role (`0040_signup_no_default_role.sql`), so a pgTAP test that creates `auth.users` must give them a role (`supabase/tests/database/cleaning_statuses.test.sql` shows how).
- `pnpm db:reset` runs `supabase db reset && pnpm db:types`, so it regenerates `src/types/database.types.ts` (generated; never hand-edit). `pnpm test:db` runs `supabase test db`.
- `git status` at plan time shows `M deno.lock`. It is not part of this work: leave it and never stage it.

## Decisions already made (do not reopen)

- **`template` is the HTML itself.** `invoice_templates.template` is required text holding one complete HTML page, with its CSS inside a `<style>` block (no separate CSS file, no `<link>`). The database only checks it is not blank; it does not parse the HTML. Keeping the page as text in the row means an editor can save it in one step and the page sits next to its company. Placeholders (`{{name}}`) are listed in the 0018 doc.
- **Storage holds only assets.** The public bucket `invoice-assets` holds what the page refers to and cannot contain itself: images (logo) and fonts. Each company's assets sit in a folder named by the company's uuid, for example `<company_id>/logo.png`. The page refers to an asset as `{{assets_url}}/logo.png`; the code that renders the invoice fills `{{assets_url}}` with the public URL of the company's folder (`<storage url>/object/public/invoice-assets/<company id>`). Nothing in the database links the page to its assets, so a page can refer to an asset that is missing.
- **The bucket is created by the migration** (not only `config.jsonc`) so every environment gets it: public (anyone with a file's URL can read it, so nothing secret goes in it; this keeps `{{assets_url}}` links working in email), 5 MiB limit per file, allowed types `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `font/woff2`, `font/woff` (no SVG, which can carry scripts; no HTML or CSS, which are in the table). Its `storage.objects` policies follow the table's permissions: select needs `invoice_templates` `read`, insert `create`, update `update`, delete `delete`.
- **`invoice_email` and `gst_percent` are columns of `companies`** (added by `0054_company_invoice_details.sql`), because they describe the company, not one template. Both are **nullable**: existing companies have no values yet and Finance supplies them (T3C-S32). When set, `invoice_email` must be non-blank and `gst_percent` is `numeric(5,2)` between 0 and 100 inclusive. `invoice_email` has no format check. The existing companies policies decide who may change them (Admin and Super Admin).
- **Drafts and versions are in.** `draft boolean not null default true` marks a template still being edited; `version integer not null default 1` (must be 1 or more) numbers the versions of a company's template. A company has many rows, one per version, and `unique (company_id, version)` stops two rows sharing a version number. This replaces the sheet's "unique `company_id`". The database does not decide which version is the live one, and does not stop a draft being used; the code that picks a template for an invoice must choose the highest `version` with `draft = false`. An invoice points to one row (`invoice_template_id`), so it keeps the version it used. The Edit, Assign and Preview screens are still not planned.
- **`locked` marks a template as final.** `locked boolean not null default false`. Future backend code sets it once an invoice uses the template, so the row stays as it was and older invoices still render properly; a locked template is changed by making a new version. Two rules are enforced by the database, for every role including the table owner: (1) **a draft cannot be locked**, a check constraint `invoice_templates_locked_not_draft` (`not (locked and draft)`), which also stops a locked row being made a draft; (2) **a locked row cannot be changed**, a `before update or delete` row trigger `invoice_templates_block_locked` that raises `restrict_violation` (SQLSTATE `23001`) when the existing row has `locked = true`, so it cannot be edited, unlocked or deleted (to change a locked template, add a new version). Locking is one update that sets `locked = true` on a row that is not a draft. Nothing sets `locked` yet: the future backend does.
- **The current template is the latest non-draft one.** For a company, the template new invoices use is the row with the highest `version` where `draft = false`, whether or not it is locked. This is a documented rule, not a column or a view; it is stated in 0018 with the query.
- **Access**: Admin and Super Admin read and write (table and files); User reads only; `anon` gets nothing. Four policies plus three `app_permissions` rows, in the same migration. No per-user ownership, so no user-isolation test beyond role checks.
- **Columns**: `invoice_templates` has exactly `id`, `company_id`, `template`, `draft`, `version`, `locked`, in that order; `companies` gains `invoice_email` then `gst_percent`. No `created_at`.
- **`template`** is required and rejects a blank or whitespace-only value; `invoice_email`, when set, rejects blank or whitespace-only values.
- **No UI** in this plan.

### Open questions (do not block)

1. Should `invoice_email` be validated as an email address?
2. No upload or editor screen: until the Edit step exists, Admins change `template` with SQL or the Supabase dashboard and load assets with the dashboard or Storage API. HTML in the table is trusted Admin input; whatever later renders it (preview, email, PDF) must sanitise or sandbox it.
3. Nothing stops the page referring to an asset that is missing, or an asset being deleted while a page refers to it. Check this where the code that renders an invoice is planned.
4. Pages (list, create, edit) for templates are not planned. Add them if Finance asks.
5. Should `companies.invoice_email` and `companies.gst_percent` become `not null` once every company has values? Today a company without them is valid, and the code that raises an invoice must handle that.
6. The company Create and Edit pages do not show the two new fields yet; until they do, set them with SQL or the Supabase dashboard. Add them to the company forms?
7. The Edit, Assign and Preview screens are not part of this plan. Editing `template` in place still changes how every invoice using that row renders; make a new version instead, and have raising an invoice store its rendered output.

## Out of scope

- Setting `locked` (the future backend does it), and approving a version (how a draft becomes live). This plan adds the columns, the lock rules and the documented rule for the current template only.
- T3C-S32 (the starting template per company; blocked on Finance data, `.claude/plans/T3C-S32-Invoice-Templates-Seed.md`).
- Other invoice tables (T3C-B28 statuses, T3C-B31 invoices).
- The Edit, Assign and Preview screens, and rendering the HTML into an invoice (email or PDF).
- UI pages (including the two new fields on the company forms), Playwright e2e specs, Vitest tests.
- Loading data into UAT or production.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B30-Invoice-Templates-Table && pnpm db:start
```

**Gate:** `git branch --show-current && ls supabase/migrations | tail -1`
**Expect:** `feat/T3C-B30-Invoice-Templates-Table`, then `0052_get_cleaning_jobs_pets.sql`. `git status --short` may list only `M deno.lock` and untracked or modified plan files; anything else, or a different last migration: stop and report. (If the invoice statuses plan has already landed, the last file is `0053_invoice_statuses.sql`; that is also fine.)

### Step 1. Migration: company invoice email and GST rate (create file)

Create `supabase/migrations/0054_company_invoice_details.sql` with exactly this content:

```sql
-- 0054_company_invoice_details: the email address and GST rate a company invoices with.

-- Existing companies have no values yet (Finance supplies them, T3C-S32), so both columns are nullable.
-- A NULL passes the checks. The existing companies policies (has_permission ... 'update') decide who may
-- change them: Admin and Super Admin, not User.
alter table public.companies
  add column invoice_email text
    constraint companies_invoice_email_not_blank
    check (char_length(trim(invoice_email)) > 0),
  add column gst_percent numeric(5, 2)
    constraint companies_gst_percent_range
    check (gst_percent between 0 and 100);
```

### Step 2. pgTAP test: company invoice details (create file)

Create `supabase/tests/database/company_invoice_details.test.sql` with exactly this content:

```sql
-- pgTAP: companies.invoice_email and companies.gst_percent. Access and constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture row, inserted as the table owner (bypasses RLS).
insert into public.companies (name) values ('Plain Co');

select has_column('public', 'companies', 'invoice_email', 'companies has invoice_email');
select has_column('public', 'companies', 'gst_percent', 'companies has gst_percent');

select lives_ok(
  $$insert into public.companies (name) values ('No Details Co')$$,
  'a company needs no invoice details'
);

-- Act as Carol (Admin role): can set them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$update public.companies set invoice_email = 'accounts@test.local', gst_percent = 10 where name = 'Plain Co'$$,
  'an Admin can set the invoice email and GST rate'
);
select is(
  (select gst_percent from public.companies where name = 'Plain Co'),
  10.00::numeric(5, 2),
  'the GST rate is stored'
);
reset role;

-- Act as Alice (User role): cannot change them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select lives_ok(
  $$update public.companies set gst_percent = 99 where name = 'Plain Co'$$,
  'a User update is silently filtered by RLS'
);
reset role;

select is(
  (select gst_percent from public.companies where name = 'Plain Co'),
  10.00::numeric(5, 2),
  'a User cannot change the GST rate'
);

-- Constraints (as owner).
select lives_ok(
  $$update public.companies set gst_percent = 0 where name = 'Plain Co'$$,
  'gst_percent 0 is allowed'
);

select lives_ok(
  $$update public.companies set gst_percent = 100 where name = 'Plain Co'$$,
  'gst_percent 100 is allowed'
);

select throws_ok(
  $$update public.companies set gst_percent = -0.01 where name = 'Plain Co'$$,
  '23514',
  null,
  'gst_percent cannot be below 0'
);

select throws_ok(
  $$update public.companies set gst_percent = 100.01 where name = 'Plain Co'$$,
  '23514',
  null,
  'gst_percent cannot be above 100'
);

select throws_ok(
  $$update public.companies set invoice_email = '   ' where name = 'Plain Co'$$,
  '23514',
  null,
  'invoice_email cannot be blank'
);

select * from finish();
rollback;
```

**Gate:**

```bash
pnpm db:reset && grep -c "gst_percent" src/types/database.types.ts && pnpm test:db
```

**Expect:** `db:reset` exits 0 and applies `0054_company_invoice_details.sql`; `grep` prints a number greater than `0`; the summary ends with `Result: PASS` and `company_invoice_details.test.sql` runs 12 tests (and `companies.test.sql` and `rbac.test.sql` still pass). If a test fails, stop and report; do not edit the test or the migration to make it pass.

### Step 3. Migration: invoice_templates (create file)

Create `supabase/migrations/0055_invoice_templates.sql` with exactly this content:

```sql
-- 0055_invoice_templates: per-company invoice template (one HTML page, CSS inside) and its asset bucket.

create table public.invoice_templates (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id),
  -- The whole template: one HTML page with its CSS in a <style> block. Images and fonts it uses are
  -- files in the 'invoice-assets' bucket, in a folder named by the company's id.
  template      text not null check (char_length(trim(template)) > 0),
  -- True while the template is still being edited; a template is approved by setting this to false.
  draft         boolean not null default true,
  -- Version number of this company's template, 1 for the first.
  version       integer not null default 1 check (version >= 1),
  -- Set by backend code once an invoice uses this template: the template is final, so make a new version
  -- instead of editing it. A draft cannot be locked; a locked row cannot be changed (trigger below).
  locked        boolean not null default false,
  constraint invoice_templates_company_id_version_key unique (company_id, version),
  constraint invoice_templates_locked_not_draft check (not (locked and draft))
);

-- A locked template is final: it cannot be updated, unlocked or deleted, by any role. Add a new version instead.
create function public.invoice_templates_block_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.locked then
    raise exception 'invoice template % is locked and cannot be changed or deleted', old.id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_templates_block_locked
  before update or delete on public.invoice_templates
  for each row execute function public.invoice_templates_block_locked();


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoice_templates enable row level security;

revoke all on public.invoice_templates from anon, authenticated;
grant select, insert, update, delete on public.invoice_templates to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoice_templates_select
  on public.invoice_templates for select to authenticated
  using ((select public.has_permission('invoice_templates', 'read')));

create policy invoice_templates_insert
  on public.invoice_templates for insert to authenticated
  with check ((select public.has_permission('invoice_templates', 'create')));

create policy invoice_templates_update
  on public.invoice_templates for update to authenticated
  using ((select public.has_permission('invoice_templates', 'update')))
  with check ((select public.has_permission('invoice_templates', 'update')));

create policy invoice_templates_delete
  on public.invoice_templates for delete to authenticated
  using ((select public.has_permission('invoice_templates', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_templates', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_templates', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_templates', true, true,  true,  true);


-- The bucket that holds the assets the templates use (one folder per company id): public, small files, no SVG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'invoice-assets', 'invoice-assets', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'font/woff2', 'font/woff']
)
on conflict (id) do nothing;

-- Files in the bucket follow the table's permissions. Anon gets nothing.
create policy invoice_asset_files_select
  on storage.objects for select to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'read')));

create policy invoice_asset_files_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'create')));

create policy invoice_asset_files_update
  on storage.objects for update to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'update')))
  with check (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'update')));

create policy invoice_asset_files_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'invoice-assets' and (select public.has_permission('invoice_templates', 'delete')));
```

The unique constraint on `(company_id, version)` already gives an index that starts with `company_id`, so there is no separate index.

### Step 4. pgTAP test: invoice_templates (create file)

Create `supabase/tests/database/invoice_templates.test.sql` with exactly this content:

```sql
-- pgTAP: invoice_templates. RLS, access, constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2'),
  ('c0000000-0000-0000-0000-000000000003', 'Test Co 3');
insert into public.invoice_templates (company_id, template)
values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>');
insert into storage.objects (bucket_id, name)
values ('invoice-assets', 'c0000000-0000-0000-0000-000000000001/logo.png');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_templates'::regclass),
  'invoice_templates has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_templates$$,
  '42501',
  null,
  'anon is denied select on invoice_templates'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000002', '<p>Template</p>')$$,
  'an Admin can insert into invoice_templates'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoice_templates) >= 1,
  'a User can read invoice_templates'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000003', '<p>Template</p>')$$,
  '42501',
  null,
  'a User cannot insert into invoice_templates'
);

select lives_ok(
  $$update public.invoice_templates set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoice_templates$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoice_templates) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>')$$,
  '23505',
  null,
  'a company cannot have two templates with the same version'
);

select is(
  (select draft from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  true,
  'a new template is a draft by default'
);

select is(
  (select version from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  1,
  'a new template is version 1 by default'
);

select is(
  (select locked from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  false,
  'a new template is not locked by default'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 0)$$,
  '23514',
  null,
  'version must be 1 or more'
);

select lives_ok(
  $$insert into public.invoice_templates (company_id, template, version, draft) values ('c0000000-0000-0000-0000-000000000001', '<p>Template v2</p>', 2, false)$$,
  'a company can have a second version of its template'
);

-- Lock rules (as owner: the trigger and the check apply to every role).
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, version, locked) values ('c0000000-0000-0000-0000-000000000001', '<p>Template v3</p>', 3, true)$$,
  '23514',
  null,
  'a new template cannot be locked while it is a draft'
);

select throws_ok(
  $$update public.invoice_templates set locked = true where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 1$$,
  '23514',
  null,
  'a draft template cannot be locked'
);

select lives_ok(
  $$update public.invoice_templates set locked = true where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  'a template that is not a draft can be locked'
);

select throws_ok(
  $$update public.invoice_templates set template = '<p>Changed</p>' where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be changed'
);

select throws_ok(
  $$update public.invoice_templates set locked = false where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be unlocked'
);

select throws_ok(
  $$delete from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be deleted'
);

select is(
  (select max(version) from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and not draft),
  2,
  'the current template is the highest non-draft version, locked or not'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values (null, 't')$$,
  '23502',
  null,
  'company_id is required'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('99999999-9999-9999-9999-999999999999', '<p>Template</p>')$$,
  '23503',
  null,
  'company_id must exist in companies'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'template is required'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '   ')$$,
  '23514',
  null,
  'template cannot be blank'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '')$$,
  '23514',
  null,
  'template cannot be empty'
);

-- The Storage bucket that holds the files.
select is(
  (select public from storage.buckets where id = 'invoice-assets'),
  true,
  'the invoice-assets bucket exists and is public'
);

set local role anon;
select is(
  (select count(*) from storage.objects where bucket_id = 'invoice-assets'),
  0::bigint,
  'anon cannot list asset files through the API'
);
reset role;

-- Alice (User role): can read the files, cannot add one.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from storage.objects where bucket_id = 'invoice-assets') >= 1,
  'a User can read asset files'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('invoice-assets', 'c0000000-0000-0000-0000-000000000002/logo.png')$$,
  '42501',
  null,
  'a User cannot add an asset file'
);
reset role;

-- Carol (Admin role): can add one.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('invoice-assets', 'c0000000-0000-0000-0000-000000000003/logo.png')$$,
  'an Admin can add an asset file'
);
reset role;

select * from finish();
rollback;
```

### Step 5. Gate (templates)

```bash
pnpm db:reset && grep -c "invoice_templates" src/types/database.types.ts && pnpm test:db
```

**Expect:** `db:reset` exits 0 and applies `0055_invoice_templates.sql`; `grep` prints a number greater than `0`; the summary ends with `Result: PASS` and `invoice_templates.test.sql` runs 31 tests. If a test fails, stop and report.

### Step 6. Docs (create `docs/architecture/0018-Invoice-Templates.md`, edit `AGENTS.md`)

The next free architecture number is `0018` (the folder ends at `0017-Password-Reset.md`). Create `docs/architecture/0018-Invoice-Templates.md` with exactly this content:

````markdown
# 0018 Invoice templates

- Ticket: T3C-B30
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`
- Date: 2026-12-04
- Status: accepted

## Decision

An invoice template is **one HTML page stored as text** in `invoice_templates.template`, with its CSS in a `<style>` block inside it. The page is not in Storage. Storage holds only the **assets** the page uses (images, fonts), in the public bucket `invoice-assets`, in a folder named by the company's uuid:

```
invoice-assets/
  <company uuid>/
    logo.png
    Figtree-Variable.woff2
```

- Keeping the page as text in the row means an editor can save it in one step, and the page sits next to its company instead of in a second system.
- A page refers to an asset as `{{assets_url}}/logo.png`. The code that renders the invoice fills `{{assets_url}}` with the location of the company's folder.
- The bucket is public: anyone with a file's URL can read it, so nothing secret goes in it. Writing and listing through the API still need the permissions below. It is 5 MiB per file, and allows PNG, JPEG, WebP, GIF, WOFF and WOFF2. SVG is not allowed because it can carry scripts.
- Assets follow the table's permissions (`app_permissions`, resource `invoice_templates`): Admin and Super Admin add, change and delete; User reads; anon gets nothing through the API.
- A company has one row per version of its template (`version`, unique with `company_id`), and a row is a `draft` (default true) until it is approved. The code that picks a template for an invoice uses the highest `version` with `draft = false`; an invoice keeps the row it used. `locked` (default false) is set by backend code once an invoice uses the row, so it is final. Assets are shared by all versions of a company: one asset folder per company.
- **Lock rules, enforced by the database for every role:** a draft cannot be locked (check constraint `invoice_templates_locked_not_draft`), and a locked row cannot be updated, unlocked or deleted (trigger `invoice_templates_block_locked`, SQLSTATE `23001`). To change a locked template, add a new version.
- **The current template** of a company is its latest non-draft version, locked or not: the row with the highest `version` where `draft = false`. New invoices use it. A draft is never used for an invoice. As a query: `select * from invoice_templates where company_id = $1 and not draft order by version desc limit 1`.
- The invoice email and the GST rate are not part of the template: they are the columns `invoice_email` and `gst_percent` of `companies`.

## Placeholders

The template is Mustache-style text: `{{name}}` is replaced by an HTML-escaped value. There are no loops: the invoice lines are one multi-line value. Money values are passed already formatted (for example `$239.00`, in CAD) and dates already written out (for example `Wednesday, November 11`). The Tidy Team template (`supabase/seeds/invoice_templates/tidy-team.html`) is the reference.

| Placeholder            | Meaning                                                                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{{company_name}}`     | the company's name (`companies.name`)                                                                                                                          |
| `{{invoice_number}}`   | for example `TT-20261111-01`: company prefix, date, then an incrementing number                                                                                |
| `{{date_today}}`       | the invoice date                                                                                                                                               |
| `{{client_full_name}}` | the client billed                                                                                                                                              |
| `{{property_address}}` | the address of the cleaned property                                                                                                                            |
| `{{service_date}}`     | the job's scheduled date                                                                                                                                       |
| `{{line_items}}`       | a list of area or item names with prices, as multi-line text, one per line (for example `Regular cleaning, 3 BR: $239.00`); the template keeps the line breaks |
| `{{subtotal}}`         | the sum of the line prices                                                                                                                                     |
| `{{gst_percent}}`      | `companies.gst_percent`, for example `5`                                                                                                                       |
| `{{gst_amount}}`       | the GST on the subtotal                                                                                                                                        |
| `{{total_due}}`        | the subtotal plus the GST                                                                                                                                      |
| `{{invoice_email}}`    | `companies.invoice_email`, where payment is sent                                                                                                               |
| `{{assets_url}}`       | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                                                                              |

Nothing builds these values yet: generating the invoice number, pricing the lines and filling the template belong to the code that raises an invoice.

## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. The code that renders an invoice must check.

## Consequences

- The HTML is trusted Admin input. Whatever renders it (email, PDF) must sanitise or sandbox it.
- There is no editor or upload screen yet; Admins change `template` with SQL or the dashboard and load assets with the dashboard or Storage API.
- Editing `template` changes how every invoice that uses it renders. Drafts and versions are not built yet.
- The local Tidy Team page is `supabase/seeds/invoice_templates/tidy-team.html`; the seed (T3C-S32) copies it into the row.
````

In `AGENTS.md`, find (exactly once):

```
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md). Password reset: [0017 Password reset](docs/architecture/0017-Password-Reset.md).
```

Replace with:

```
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md). Password reset: [0017 Password reset](docs/architecture/0017-Password-Reset.md).
- Invoices: [0018 Invoice templates](docs/architecture/0018-Invoice-Templates.md).
```

**Gate:** `grep -c "0018-Invoice-Templates" AGENTS.md && ls docs/architecture | tail -1`
**Expect:** `1`, then `0018-Invoice-Templates.md`. If `0018` is already taken, stop and report.

### Step 7. Final gate

```bash
pnpm typecheck && pnpm lint && pnpm format:check && git status --short
```

**Expect:** the three commands exit 0, and `git status --short` lists only: `supabase/migrations/0054_company_invoice_details.sql`, `supabase/migrations/0055_invoice_templates.sql`, `supabase/tests/database/company_invoice_details.test.sql`, `supabase/tests/database/invoice_templates.test.sql`, `src/types/database.types.ts`, `AGENTS.md`, `docs/architecture/0018-Invoice-Templates.md`, this plan file and the pre-existing `deno.lock`. Anything else: stop and report.

## Rollback

- Before commit: `git switch main && git branch -D feat/T3C-B30-Invoice-Templates-Table`, then `pnpm db:reset`.
- After merge, if a hosted DB already has the migrations: add a new migration that drops the four `invoice_asset_files_*` policies on `storage.objects`, deletes `app_permissions` rows where `resource = 'invoice_templates'` drops `public.invoice_templates` (this also drops its trigger) and drops the function `public.invoice_templates_block_locked()`. Remove the bucket and its files with the Storage API (SQL deletes are blocked). Dropping `companies.invoice_email` and `companies.gst_percent` loses any values Finance has entered: **stop and ask first**. Never edit or delete an applied migration. Stop and ask first if `invoices` already references the templates table.

## Conventional commits

Branch: `feat/T3C-B30-Invoice-Templates-Table` (from `main`). Stage explicit paths only. Each commit leaves the suites green. Every commit ends with:

```
Refs: T3C-B30

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `feat(db): add invoice email and GST rate to companies`
   Files: `supabase/migrations/0054_company_invoice_details.sql`, `src/types/database.types.ts`
2. `test(db): cover the company invoice details`
   Files: `supabase/tests/database/company_invoice_details.test.sql`
3. `feat(db): add invoice_templates table with role-based RLS`
   Files: `supabase/migrations/0055_invoice_templates.sql`, `src/types/database.types.ts`
4. `test(db): cover invoice_templates constraints and access`
   Files: `supabase/tests/database/invoice_templates.test.sql`
5. `docs(agents): document the invoice templates`
   Files: `AGENTS.md`, `docs/architecture/0018-Invoice-Templates.md`
6. `docs(plans): add T3C-B30 plan`
   Files: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`

PR title: `feat(db): add invoice templates and company invoice details` (body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). Merge with a normal merge commit.
