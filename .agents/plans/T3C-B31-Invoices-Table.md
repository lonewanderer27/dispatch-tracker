# T3C-B31 Add the invoices table

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

Source: sprint sheet `The Tidy Team - Digital Platforms Sprint - Sprint 2_ Nov-23-27-2026'.csv`.

- **T3C-B31** (Backend, Highest): "As a finance user, I want to raise an invoice for a completed clean, so that the client can be billed and I can track payment." Acceptance: table `invoices` with columns `id`, `cleaning_job_id`, `client_id`, `invoice_status_id`, `invoice_template_id`, `description`; the four ids are required foreign keys; `invoice_status_id` defaults to Draft; `description` is optional text.

The sheet lists this story's pre-requisites as "T3C-B6, T3C-B15, T3C-B28, T3C-S29, T3C-B30". T3C-B30 is the invoice templates table, so this plan must run after `.claude/plans/T3C-B30-Invoice-Templates-Table.md` (migration `0055` before `0056`).

## Facts (verified 2026-12-04)

1. Branch is `main`. This plan adds `supabase/migrations/0056_invoices.sql`. Required earlier migrations (plans that create them): `0053_invoice_statuses.sql` (`.claude/plans/T3C-B28-S29-Invoice-Statuses-Table.md`) and `0055_invoice_templates.sql` (`.claude/plans/T3C-B30-Invoice-Templates-Table.md`). If either is missing, **stop and report**.
2. The statuses seed must be applied: the `Draft` row with id `20000000-0000-0000-0000-000000000001` must exist after `pnpm db:reset` (`supabase/seeds/20_invoice_statuses.sql`). If it does not, stop and report.
3. Referenced tables exist: `public.clients` (`0007`), `public.cleaning_jobs` (`0022`; required columns are `schedule`, `client_id`, `property_id`, `est_hours`, `cleaners_needed`, `rate`; `cleaning_status_id` defaults to Booked). A `cleaning_jobs` fixture therefore needs a `properties` row, which needs a `property_types` row (see `supabase/tests/database/cleaning_job_assignments.test.sql`).
4. No migration, seed, test or type mentions `invoices` yet.

- Pattern to copy: `supabase/migrations/0012_cleaning_statuses.sql` (RLS on, `revoke all` from `anon, authenticated`, explicit `grant`, four policies calling `(select public.has_permission('<table>', '<action>'))`, three `app_permissions` rows: Admin `30000000-0000-0000-0000-000000000001` and Super Admin `…0003` read and write, User `…0002` reads only). `rbac.test.sql` fails if a table has no row for a role. Foreign keys get an index, as in `0022_cleaning_jobs.sql`.
- A new sign-up has no role (`0040_signup_no_default_role.sql`), so a pgTAP test that creates `auth.users` must give them a role (`supabase/tests/database/cleaning_statuses.test.sql` shows how).
- `pnpm db:reset` runs `supabase db reset && pnpm db:types`, so it regenerates `src/types/database.types.ts` (generated; never hand-edit). `pnpm test:db` runs `supabase test db`.
- `git status` at plan time shows `M deno.lock`. It is not part of this work: leave it and never stage it.

## Decisions already made (do not reopen)

- **A sent, paid or void invoice is frozen except for its status.** A `before update` row trigger `invoices_block_sent_edits` raises `restrict_violation` (SQLSTATE `23001`) when the existing row's status is Sent (`20000000-0000-0000-0000-000000000002`), Paid (`…0003`) or Void (`…0004`, added in T3C-B28-S29) and any column other than `invoice_status_id` would change (compared as `to_jsonb(new) - 'invoice_status_id'` against the same for `old`). It applies to every role, including the table owner. A status change passes this trigger (the allowed status moves are limited by `invoices_check_status_move`, next), so a sent or paid invoice can still be voided. Only a Draft can be edited. The fix for a wrong sent invoice is to void it and raise a new one. Statuses are matched by the fixed ids from the statuses seed.
- **Status moves are limited** by a `before update` row trigger `invoices_check_status_move` that raises `check_violation` (`23514`) when `invoice_status_id` changes to a move not in this list: Draft to Sent, Sent to Paid, Sent to Void, Paid to Void (ids `20000000-0000-0000-0000-00000000000{1..4}` for Draft, Sent, Paid, Void). Void is final: nothing leaves it. Nothing goes back to Draft, and a Draft cannot skip to Paid or go to Void (delete a draft instead). Setting the same status again is not a move and passes. **A new invoice must be inserted as Draft**: the same trigger (`before insert or update`) raises `23514` on an insert whose status is not Draft (a null status is left to the not-null check). Applies to every role. Because of this, an insert with a status id that does not exist is rejected by the trigger before the foreign key can report it, so there is no test of that foreign key.
- **A sent or paid invoice cannot be deleted; a draft or void one can.** A second row trigger, `invoices_block_sent_deletes` (`before delete`), raises `restrict_violation` (`23001`) when the existing row's status is Sent or Paid. Voiding an invoice is therefore the way to make it deletable. It applies to every role, including the table owner.
- All four foreign keys are `no action`: a job, client, status or template that has invoices cannot be deleted (invoices are financial records).
- The Draft default is the fixed uuid from the statuses seed, written as a literal.
- Not unique per job: a job can have more than one invoice (rare, but allowed; the owner confirmed). There is no unique constraint and no trigger on this.
- **The links between the invoice, job, client and template are checked by the database**, by a `before insert or update` row trigger `invoices_check_links` that raises `check_violation` (`23514`) when: (1) `client_id` is not the `client_id` of the invoice's cleaning job; (2) the template's company is not the client's company (`invoice_templates.company_id` against `clients.company_id`); (3) the template is a draft (`invoice_templates.draft`), checked on insert and when `invoice_template_id` changes, so an invoice cannot be created with, or moved to, a draft template. The checks run on insert and when a column they read changes; an id that does not exist is left to the foreign key (`23503`). Applies to every role.
- **Backend only**: no list, create or edit invoice pages, now or in this plan.
- **Access**: Admin and Super Admin read and write; User reads only; `anon` gets nothing. Four policies plus three `app_permissions` rows, in the same migration. No per-user ownership, so no user-isolation test beyond role checks.
- **Columns**: the story's six, in the story order, then `data` added by the owner. No `created_at`.
- **`data jsonb not null default '{}'`** holds the answers: the values the template needs, as one JSON object keyed by placeholder name without the braces, for example `{"client_full_name": "Ellen Park", "service_date": "November 11, 2026", "line_items": "Regular cleaning: $479.00", "subtotal": "$479.00"}`. A check requires it to be a JSON object (not an array, string or null). The database does not check the keys against the template's placeholders. The system fills it in; rendering the invoice from the template and `data` is not part of this plan.
- **No UI** in this plan.

### Open questions (do not block)

None.

## Out of scope

- Other invoice tables (T3C-B28 statuses, T3C-B30 templates) and the template seed (T3C-S32).
- Rendering or sending invoices.
- UI pages, Playwright e2e specs, Vitest tests.
- Loading data into UAT or production. The four statuses will be seeded there later; until then the Draft default does not work in those environments.
- Locking a template when its invoice is sent: the UI does it later, as frontend code.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B31-Invoices-Table && pnpm db:start
```

**Gate:** `git branch --show-current && ls supabase/migrations | grep invoice`
**Expect:** `feat/T3C-B31-Invoices-Table`, then `0053_invoice_statuses.sql` and `0055_invoice_templates.sql`. `git status --short` may list only `M deno.lock` and untracked or modified plan files; anything else, or a missing migration: stop and report.

### Step 1. Migration (create file)

Create `supabase/migrations/0056_invoices.sql` with exactly this content:

```sql
-- 0056_invoices: invoices raised for completed cleans.

create table public.invoices (
  id                  uuid primary key default gen_random_uuid(),
  cleaning_job_id     uuid not null references public.cleaning_jobs (id),
  client_id           uuid not null references public.clients (id),
  invoice_status_id   uuid not null
    default '20000000-0000-0000-0000-000000000001'  -- Draft (fixed id seeded by 20_invoice_statuses.sql)
    references public.invoice_statuses (id),
  invoice_template_id uuid not null references public.invoice_templates (id),
  description         text,
  -- The answers: the values the template's placeholders need, as a JSON object keyed by placeholder name.
  data                jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object')
);

-- A sent, paid or void invoice is final apart from its status. Only a draft can be edited. Applies to every role.
create function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')  -- Sent, Paid, Void
     and (to_jsonb(new) - 'invoice_status_id') is distinct from (to_jsonb(old) - 'invoice_status_id') then
    raise exception 'invoice % is sent, paid or void: only its status can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create trigger invoices_block_sent_edits
  before update on public.invoices
  for each row execute function public.invoices_block_sent_edits();

-- A sent or paid invoice cannot be deleted. Void it first; a draft or void invoice can be deleted. Applies to every role.
create function public.invoices_block_sent_deletes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003') then  -- Sent, Paid
    raise exception 'invoice % is sent or paid and cannot be deleted', old.id
      using errcode = 'restrict_violation';
  end if;
  return old;
end;
$$;

-- The invoice's client must be the job's client, its template must belong to the client's company, and the
-- template must not be a draft. An id that does not exist is left to the foreign keys. Applies to every role.
create function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_job_client       uuid;
  v_client_company   uuid;
  v_template_company uuid;
  v_template_draft   boolean;
begin
  if tg_op = 'INSERT'
     or new.cleaning_job_id is distinct from old.cleaning_job_id
     or new.client_id is distinct from old.client_id then
    select client_id into v_job_client from public.cleaning_jobs where id = new.cleaning_job_id;
    if v_job_client is not null and v_job_client <> new.client_id then
      raise exception 'invoice client % is not the client % of cleaning job %', new.client_id, v_job_client, new.cleaning_job_id
        using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.client_id is distinct from old.client_id
     or new.invoice_template_id is distinct from old.invoice_template_id then
    select company_id into v_client_company from public.clients where id = new.client_id;
    select company_id, draft into v_template_company, v_template_draft
      from public.invoice_templates where id = new.invoice_template_id;
    if v_client_company is not null and v_template_company is not null and v_template_company <> v_client_company then
      raise exception 'invoice template % does not belong to the company of client %', new.invoice_template_id, new.client_id
        using errcode = 'check_violation';
    end if;
    if (tg_op = 'INSERT' or new.invoice_template_id is distinct from old.invoice_template_id) and v_template_draft then
      raise exception 'invoice template % is a draft and cannot be used for an invoice', new.invoice_template_id
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger invoices_check_links
  before insert or update on public.invoices
  for each row execute function public.invoices_check_links();

-- A new invoice must be a draft. After that, status moves: Draft to Sent, Sent to Paid, Sent to Void, Paid to Void.
-- Void is final. Applies to every role.
create function public.invoices_check_status_move()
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
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Draft to Sent
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent to Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent to Void
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000004'::uuid)   -- Paid to Void
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger invoices_check_status_move
  before insert or update on public.invoices
  for each row execute function public.invoices_check_status_move();

create trigger invoices_block_sent_deletes
  before delete on public.invoices
  for each row execute function public.invoices_block_sent_deletes();

create index invoices_cleaning_job_id_idx on public.invoices (cleaning_job_id);
create index invoices_client_id_idx on public.invoices (client_id);
create index invoices_invoice_status_id_idx on public.invoices (invoice_status_id);
create index invoices_invoice_template_id_idx on public.invoices (invoice_template_id);


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoices enable row level security;

revoke all on public.invoices from anon, authenticated;
grant select, insert, update, delete on public.invoices to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoices_select
  on public.invoices for select to authenticated
  using ((select public.has_permission('invoices', 'read')));

create policy invoices_insert
  on public.invoices for insert to authenticated
  with check ((select public.has_permission('invoices', 'create')));

create policy invoices_update
  on public.invoices for update to authenticated
  using ((select public.has_permission('invoices', 'update')))
  with check ((select public.has_permission('invoices', 'update')));

create policy invoices_delete
  on public.invoices for delete to authenticated
  using ((select public.has_permission('invoices', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoices', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoices', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoices', true, true,  true,  true);
```

### Step 2. pgTAP test (create file)

Create `supabase/tests/database/invoices.test.sql` with exactly this content:

```sql
-- pgTAP: invoices. RLS, access, constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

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
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate)
values ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 50.00);
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Other Client');
-- Templates: 01 is the one the tests use (approved, company 01); 02 belongs to another company; 03 is a draft.
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);
insert into public.invoice_templates (id, company_id, template, version)
values ('c8000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 2);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices'::regclass),
  'invoices has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoices$$,
  '42501',
  null,
  'anon is denied select on invoices'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'an Admin can insert into invoices'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoices) >= 1,
  'a User can read invoices'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot insert into invoices'
);

select lives_ok(
  $$update public.invoices set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoices$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoices) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select is(
  (select invoice_status_id from public.invoices where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001' limit 1),
  '20000000-0000-0000-0000-000000000001'::uuid,
  'new invoices default to the Draft status'
);

select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, description) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'With a description')$$,
  'description is optional and a job can have more than one invoice'
);

select is(
  (select data from public.invoices where description is null limit 1),
  '{}'::jsonb,
  'data defaults to an empty object'
);

select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '{"client_full_name": "Ellen Park", "subtotal": "$479.00"}')$$,
  'data stores the answers as a JSON object'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '["not", "an", "object"]')$$,
  '23514',
  null,
  'data must be a JSON object'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'data is required'
);

-- Sent, paid and void invoices are frozen except for the status (as owner: the trigger applies to every role).
select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id, description) values ('c9000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'Freeze test')$$,
  'a draft invoice can be inserted'
);

select lives_ok(
  $$update public.invoices set description = 'Edited while draft' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a draft invoice can be edited'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a draft invoice can be marked Sent'
);

select throws_ok(
  $$update public.invoices set description = 'Edited after sending' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a sent invoice cannot have its description changed'
);

select throws_ok(
  $$update public.invoices set data = '{"subtotal": "$1.00"}' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a sent invoice cannot have its data changed'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a sent invoice can be marked Paid (status only)'
);

select throws_ok(
  $$update public.invoices set invoice_template_id = 'c8000000-0000-0000-0000-000000000001', description = 'Edited after payment' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a paid invoice cannot be edited'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000004' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a paid invoice can be voided (status only)'
);

select throws_ok(
  $$update public.invoices set description = 'Edited after voiding' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a void invoice cannot be edited'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000001' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'a void invoice cannot be moved to another status'
);

-- Deleting: sent and paid invoices stay; draft and void invoices can go.
select lives_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a void invoice can be deleted'
);

select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id) values ('c9000000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'a draft invoice can be inserted to be sent'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  'that draft invoice can be marked Sent'
);

select throws_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23001',
  null,
  'a sent invoice cannot be deleted'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  'a sent invoice can be marked Paid'
);

select throws_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23001',
  null,
  'a paid invoice cannot be deleted'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000001' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'a paid invoice cannot go back to Draft'
);

select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id) values ('c9000000-0000-0000-0000-000000000003', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'a draft invoice can be inserted for the delete test'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000003'$$,
  '23514',
  null,
  'a draft invoice cannot skip to Paid'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000004' where id = 'c9000000-0000-0000-0000-000000000003'$$,
  '23514',
  null,
  'a draft invoice cannot be voided'
);

select lives_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000003'$$,
  'a draft invoice can be deleted'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values (null, 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'cleaning_job_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'client_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'invoice_template_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_status_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'invoice_status_id cannot be null'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('99999999-9999-9999-9999-999999999999', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '23503',
  null,
  'cleaning_job_id must exist in cleaning_jobs'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', 'c8000000-0000-0000-0000-000000000001')$$,
  '23503',
  null,
  'client_id must exist in clients'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_status_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'a new invoice must be a draft'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999')$$,
  '23503',
  null,
  'invoice_template_id must exist in invoice_templates'
);

-- Links between the invoice, the job, the client and the template (as owner: the trigger applies to every role).
select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'an invoice client must be the client of its cleaning job'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000002')$$,
  '23514',
  null,
  'an invoice template must belong to the company of the client'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000003')$$,
  '23514',
  null,
  'an invoice cannot be created with a draft template'
);

select throws_ok(
  $$update public.invoices set invoice_template_id = 'c8000000-0000-0000-0000-000000000003' where description is null$$,
  '23514',
  null,
  'an invoice cannot be moved to a draft template'
);

select * from finish();
rollback;
```

### Step 3. Gate

```bash
pnpm db:reset && grep -c "invoices" src/types/database.types.ts && pnpm test:db
```

**Expect:** `db:reset` exits 0 and applies `0056_invoices.sql`; `grep` prints a number greater than `0`; the summary ends with `Result: PASS` and `invoices.test.sql` runs 47 tests. If a test fails, stop and report; do not edit the test or the migration to make it pass.

### Step 4. Final gate

```bash
pnpm typecheck && pnpm lint && pnpm format:check && git status --short
```

**Expect:** the three commands exit 0, and `git status --short` lists only: `supabase/migrations/0056_invoices.sql`, `supabase/tests/database/invoices.test.sql`, `src/types/database.types.ts`, this plan file and the pre-existing `deno.lock`. Anything else: stop and report.

## Rollback

- Before commit: `git switch main && git branch -D feat/T3C-B31-Invoices-Table`, then `pnpm db:reset`.
- After merge, if a hosted DB already has `0056_invoices.sql`: add a new migration that deletes `app_permissions` rows where `resource = 'invoices'` drops `public.invoices` (this also drops its triggers) and drops the functions `public.invoices_block_sent_edits()`, `public.invoices_block_sent_deletes()`, `public.invoices_check_links()` and `public.invoices_check_status_move()`. Never edit or delete an applied migration. Stop and ask first if other tables already reference `invoices`.

## Conventional commits

Branch: `feat/T3C-B31-Invoices-Table` (from `main`). Stage explicit paths only. Each commit leaves the suites green. Every commit ends with:

```
Refs: T3C-B31

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `feat(db): add invoices table with role-based RLS`
   Files: `supabase/migrations/0056_invoices.sql`, `src/types/database.types.ts`
2. `test(db): cover invoices constraints and access`
   Files: `supabase/tests/database/invoices.test.sql`
3. `docs(plans): add T3C-B31 plan`
   Files: `.claude/plans/T3C-B31-Invoices-Table.md`

PR title: `feat(db): add invoices table` (body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). Merge with a normal merge commit.
