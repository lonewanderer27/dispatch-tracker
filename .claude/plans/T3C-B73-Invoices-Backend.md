# T3C-B73 Invoices backend: bill a client or a company, lines, totals, payment, numbers and a render function

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. This plan changes the database, so every database gate runs against the **local** stack only (`pnpm db:start`). The migration and the pgTAP files below were run against the local database in a rolled-back transaction when this plan was written (see Facts 12). The edge function was tested with stubs only; step 8 is its first run against the real stack.

> **Later changes (2026-12-09).** An invoice now also stores optional `terms_and_conditions`
> (`invoices.terms_and_conditions`), and `save_invoice` takes `p_terms_and_conditions text default null`
> after `p_lines`. The draft body of `render-invoice` accepts `terms_and_conditions` too. The view's
> `NUMBER_PLACEHOLDER` is `Invoice #` (a draft's `invoice_number` is empty and `invoice_title` fills the
> `<title>`). Current source: `supabase/migrations/0078_invoices_billing.sql`,
> `supabase/functions/render-invoice/` and `docs/architecture/0022-Invoices.md`. The code below is the
> original plan.

## User story

As an Admin, I want invoices saved and changed only through safe database functions, so that numbers, totals, status moves and payments are always correct and nobody can bypass them.

## Acceptance criteria (QA)

Schema

1. An invoice bills a client **or** a company: exactly one of `client_id` and `bill_to_company_id` is set, and a company cannot bill itself. `cleaning_job_id` is optional.
2. An invoice has `issued_by_company_id`, and its template must belong to that company and not be a draft.
3. An invoice has lines (`invoice_lines`: description, quantity above 0, unit price 0 or more). Lines can only change while the invoice is a Draft.
4. An invoice stores `gst_percent`, `subtotal`, `gst_amount` and `total`, computed by the database, plus `invoice_date`, `due_date`, `notes`, `void_reason` and three payment columns.
5. `invoice_templates.variant` (default `classic`); a company's template is unique by company, variant and version.

Status and access

6. Moves allowed: Draft to Sent, Draft to Void, Sent to Paid, Sent to Void, Paid to Sent. Void is final. A Paid invoice cannot be voided.
7. Only a Draft can be edited. Status, payment details, void reason and `updated_at` can change on any invoice.
8. An invoice cannot be deleted by any role, including the table owner. `app_permissions` has `delete = false` for invoices.
9. Admin and Super Admin read and write; User reads only; anon gets nothing.

Functions

10. `save_invoice` creates a draft with the number `PREFIX-YYYYMMDD-NN` (prefix = initials of the company name without a leading "The"), or replaces a draft's fields and lines. A stale `updated_at` raises `40001`.
11. Subtotal, GST and total are rounded to cents and computed from the lines and the issuer's `gst_percent`. A missing GST rate, no lines, a blank description or a zero quantity raises `22023`.
12. `issue_invoice` moves Draft to Sent and locks the template row. An invoice with no lines cannot be issued.
13. `void_invoice`, `mark_invoice_paid` and `unmark_invoice_paid` check the expected status (`40001` on a stale one, `22023` on a status that does not allow the action) and the permission (`42501`). A paid date in the future raises `22023`.
14. `get_invoices` returns one page, searched by number or bill-to name, filtered by status, sorted by date, number, client, total or status, with the total count; void invoices are left out unless asked.
15. The edge function `render-invoice` returns `{ html }` for a saved invoice (`{ invoice_id }`) or an unsaved draft (`{ draft }`), with Mustache sections for lines, notes, paid and void, and refuses a template that uses `{{{ }}}` or `{{& }}`.
16. `db:reset` seeds four demo invoices, one per status.

## Why

The `invoices` table of `0056` ties an invoice to one cleaning job and one client, has no lines, totals or number, lets a Paid invoice be voided and a Draft be deleted, and its templates are one per company. The goal is to invoice a subcontractor company or an individual client, with several template styles, a payment record and a void instead of a delete. All money logic lives in Postgres so the Cloudflare-hosted web app stays a plain client.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`. Latest migration is `supabase/migrations/0077_get_clients_company_filter.sql`; this plan adds `0078`.
2. `supabase/migrations/0056_invoices.sql` creates `invoices` with `cleaning_job_id uuid not null`, `client_id uuid not null`, `invoice_status_id`, `invoice_template_id`, `description`, `data jsonb`, the triggers `invoices_block_sent_edits`, `invoices_block_sent_deletes`, `invoices_check_links`, `invoices_check_status_move`, RLS, grants (`select, insert, update, delete`) and four policies. `0055_invoice_templates.sql:16` has `constraint invoice_templates_company_id_version_key unique (company_id, version)`.
3. Statuses are seeded in `supabase/seeds/20_invoice_statuses.sql` with fixed ids `20000000-0000-0000-0000-00000000000{1..4}` = Draft, Sent, Paid, Void. Roles: Admin `30000000-0000-0000-0000-000000000001`, User `...0002`, Super Admin `...0003`.
4. `supabase/seeds/21_invoice_templates.sql:1014` is `on conflict (company_id, version) do nothing;`. Once the unique key changes this line fails, so it must change in the same commit as the migration.
5. Companies are seeded in `supabase/seeds/02_companies.sql` with fixed ids `b0000000-0000-0000-0000-00000000000{1..4}` (The Tidy Team, Total Home Care, Maids in Pink, Diamond MIP). The Tidy Team's GST rate is 10 (`22_company_billing_details.sql`).
6. `supabase/config.jsonc:82-105` lists the seeds in `sql_paths` (the last is `./seeds/22_company_billing_details.sql` at line 104) and `supabase/config.jsonc:491-496` is the `"functions"` block with only `exchange-rate` (`verify_jwt: true`).
7. `supabase/functions/exchange-rate/` is the pattern for a function: `index.ts` exports `handler` and starts `Deno.serve` only under `import.meta.main`; `index.test.ts` stubs the network. `package.json` has `"test:fn": "deno test --allow-env --allow-net supabase/functions/ || (echo 'No Deno tests found' && exit 0)"`. **That script reports success even when a test fails**, so the gates below call `deno test` directly.
8. `supabase/functions/.env.example` exists and `supabase/functions/.env` is git-ignored. `.github/workflows/ci.yml:127` writes `EXCHANGE_API_URL=...` into `supabase/functions/.env` and runs `supabase functions serve --env-file supabase/functions/.env`.
9. `AGENTS.md:46` is `                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details`, `AGENTS.md:47` starts `  functions/exchange-rate/     edge function + Deno tests;` and `AGENTS.md:99` is the `- Invoices:` line of the architecture list. The next free architecture file number is `0022` (`0021-Clients-List-Function.md` is the latest).
10. `src/` and `e2e/` have no code that uses the `invoices` table yet (only the generated `src/types/database.types.ts` mentions it).
11. The pattern for a compare-and-set function is `supabase/migrations/0058_set_cleaning_job_status.sql` and `docs/architecture/0019-Compare-And-Set-Updates.md`. Tests of the old `invoices` table are in `supabase/tests/database/invoices.test.sql` (47 assertions) and break with the new schema, so step 3 replaces the file.
12. Verification done when this plan was written, on the local stack with no change kept (each run inside `begin; ... rollback;`): migration `0078` applies; the new `invoices.test.sql` (89 assertions, which pass with and without the demo seed loaded) and `invoices_seed.test.sql` (7) pass; the existing `invoice_templates.test.sql`, `rbac.test.sql`, `invoice_statuses.test.sql` and `company_billing_details.test.sql` still pass with `0078` applied; seed 23 runs twice without error. The edge function's pure code and its handler (with a stub database) passed 21 tests under Node, not Deno. **Deno was not installed on the machine that wrote this plan**, and the function has not run against a real PostgREST.

## Interface the frontend plans (T3C-F74 to F78) rely on

Table `invoices` columns used by the app: `id`, `invoice_number`, `invoice_date`, `due_date`, `issued_by_company_id`, `client_id`, `bill_to_company_id`, `invoice_template_id`, `invoice_status_id`, `notes`, `void_reason`, `gst_percent`, `subtotal`, `gst_amount`, `total`, `paid_on`, `payment_method`, `payment_reference`, `updated_at`. Table `invoice_lines`: `id`, `invoice_id`, `position`, `description`, `quantity`, `unit_price`. Table `invoice_templates` gains `variant`.

RPCs (all `security invoker`, called with `supabase.rpc`):

| Call                                                                                                                                                                                    | Returns                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `save_invoice({ p_invoice_id, p_expected_updated_at, p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, p_invoice_date, p_due_date, p_notes, p_lines })` | the invoice `uuid`. `p_invoice_id` and `p_expected_updated_at` are `null` to create. `p_expected_updated_at` is the `updated_at` **string exactly as loaded** (do not pass it through `Date`: it has microseconds). `p_lines` is `[{ description, quantity, unit_price }]`. |
| `issue_invoice({ p_invoice_id })`                                                                                                                                                       | nothing                                                                                                                                                                                                                                                                     |
| `void_invoice({ p_invoice_id, p_expected_status_id, p_reason })`                                                                                                                        | nothing                                                                                                                                                                                                                                                                     |
| `mark_invoice_paid({ p_invoice_id, p_expected_status_id, p_paid_on, p_payment_method, p_payment_reference })`                                                                           | nothing; `p_paid_on` is `YYYY-MM-DD`                                                                                                                                                                                                                                        |
| `unmark_invoice_paid({ p_invoice_id, p_expected_status_id })`                                                                                                                           | nothing                                                                                                                                                                                                                                                                     |
| `get_invoices({ p_search, p_status_ids, p_include_void, p_sort_by, p_sort_dir, p_page, p_page_size })`                                                                                  | rows `{ id, invoice_number, invoice_date, due_date, bill_to_name, bill_to_kind ('client' or 'company'), issued_by_name, total, status_id, status_name, paid_on, updated_at, total_count }`; `p_sort_by` is one of `date`, `number`, `client`, `total`, `status`             |
| `price_invoice_lines({ p_lines, p_company_id })`                                                                                                                                        | `{ gst_percent, subtotal, gst_amount, total, lines: [{ position, description, quantity, unit_price, amount }] }`                                                                                                                                                            |

Errors come back as a Supabase error with `code`: `42501`, `40001`, `22023`, `23514` (a check, for example both a client and a company), `23001` (a frozen invoice). The message is written for the user.

Edge function: `supabase.functions.invoke('render-invoice', { body })` with `body` = `{ invoice_id }` or `{ draft: { issued_by_company_id, client_id, bill_to_company_id, variant, invoice_date, due_date, notes, lines } }` (exactly one of `client_id` and `bill_to_company_id` is non-null). Response `{ html }`. Errors: `400` bad body, `404` not found (or no approved template for that variant), `422` pricing failed (the message says why, for example no GST rate) or the template is unsafe.

Status ids: Draft `20000000-0000-0000-0000-000000000001`, Sent `...0002`, Paid `...0003`, Void `...0004`. The default issuing company is The Tidy Team, found by name (`companies.name = 'The Tidy Team'`), not by id.

## Decisions already made (do not reopen)

- Payment is three columns on `invoices`, not a payments table. No `paid_amount`: it would always equal `total`.
- Paid to Sent ("unmark paid") exists so a wrong "mark paid" can be undone. Admin and Super Admin can do it.
- An invoice is never deleted; void instead. Not even a Draft.
- Totals are stored at save time (a later GST change does not change an issued invoice) and computed only by `price_invoice_lines`.
- Invoice number format `PREFIX-YYYYMMDD-NN`, made on the first save from the invoice date, with the count taken under an advisory lock.
- The template `variant` default is `classic`, so the existing seeded templates and rows need no change. A company's styles are its variants that have an approved row.
- Templates stay HTML with Mustache, rendered by the edge function with the `mustache` npm package, not by SQL and not by React. Triple braces are refused. The old placeholders `{{line_items}}`, `{{property_address}}` and `{{service_date}}` are still filled (the last two empty) so the other companies' seeded templates keep working.
- The preview and the print come from the same function; the browser never computes money.
- `invoices.data` (JSON answers) stays in the table, unused by new code.
- The local `.env` for functions needs `ASSETS_PUBLIC_URL=http://127.0.0.1:54321`: inside the edge runtime `SUPABASE_URL` is a container address the browser cannot open.

**Open question (does not block):** a hosted project needs `ASSETS_PUBLIC_URL` only if its `SUPABASE_URL` is not the public address; on Supabase Cloud it is, so nothing is set.

## Out of scope

- Any screen (T3C-F74 to F78) and the template seeds for the four styles (T3C-F79).
- A payments table or partial payments; credit notes; emailing an invoice; PDF generation on a server.
- Linking an invoice to a cleaning job in the app (the column stays, optional).
- Hosted (UAT) rollout: a merge to `main` deploys the migration (0015); the new function is deployed with `supabase functions deploy render-invoice` by whoever deploys.

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-B73-Invoices-Backend
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
deno --version
```

**Expect:** the branch is created; one line `supabase_db_dispatch-tracker` (if not, run `pnpm db:start` and repeat); a line starting `deno 2.`. **If `deno` is not found, stop and report**: the function tests cannot run without it (CI has it).

### Step 1. The migration

Create `supabase/migrations/0078_invoices_billing.sql` with exactly this content:

```sql
-- 0078_invoices_billing: invoices billed to a client or a company, with lines, totals, payment and a
-- number (T3C-B73). Also adds the style (variant) of an invoice template.
--
-- Status ids are the fixed ids from 20_invoice_statuses.sql:
--   ...0001 Draft, ...0002 Sent, ...0003 Paid, ...0004 Void.

-- 1. Template variants. A company has one current template per variant (latest non-draft version).
alter table public.invoice_templates
  add column variant text not null default 'classic'
    constraint invoice_templates_variant_not_blank check (char_length(trim(variant)) > 0);

alter table public.invoice_templates drop constraint invoice_templates_company_id_version_key;
alter table public.invoice_templates
  add constraint invoice_templates_company_id_variant_version_key unique (company_id, variant, version);


-- 2. New invoice columns. An invoice is no longer tied to a cleaning job and bills a client or a company.
alter table public.invoices
  alter column cleaning_job_id drop not null,
  alter column client_id drop not null,
  add column bill_to_company_id  uuid references public.companies (id),
  add column issued_by_company_id uuid references public.companies (id),
  add column invoice_number      text,
  add column invoice_date        date not null default current_date,
  add column due_date            date,
  add column notes               text,
  add column void_reason         text,
  add column gst_percent         numeric(5, 2)  not null default 0 check (gst_percent between 0 and 100),
  add column subtotal            numeric(12, 2) not null default 0 check (subtotal >= 0),
  add column gst_amount          numeric(12, 2) not null default 0 check (gst_amount >= 0),
  add column total               numeric(12, 2) not null default 0 check (total >= 0),
  add column paid_on             date,
  add column payment_method      text,
  add column payment_reference   text,
  add column updated_at          timestamptz not null default now();

-- Existing rows (none on a fresh stack): the issuer is the template's company, the number a LEGACY one.
-- The edit-freeze trigger is switched off for this one backfill.
alter table public.invoices disable trigger user;
update public.invoices i
   set issued_by_company_id = t.company_id,
       invoice_number = 'LEGACY-' || left(i.id::text, 8)
  from public.invoice_templates t
 where t.id = i.invoice_template_id;
alter table public.invoices enable trigger user;

alter table public.invoices
  alter column issued_by_company_id set not null,
  alter column invoice_number set not null;

alter table public.invoices
  add constraint invoices_invoice_number_key unique (invoice_number),
  add constraint invoices_invoice_number_not_blank check (char_length(trim(invoice_number)) > 0),
  add constraint invoices_bill_to_one check (num_nonnulls(client_id, bill_to_company_id) = 1),
  add constraint invoices_bill_to_not_issuer check (bill_to_company_id is distinct from issued_by_company_id),
  add constraint invoices_due_after_invoice_date check (due_date is null or due_date >= invoice_date),
  add constraint invoices_paid_matches_status
    check ((invoice_status_id = '20000000-0000-0000-0000-000000000003') = (paid_on is not null)),
  add constraint invoices_payment_only_when_paid
    check (paid_on is not null or (payment_method is null and payment_reference is null)),
  add constraint invoices_payment_method_not_blank
    check (payment_method is null or char_length(trim(payment_method)) > 0),
  add constraint invoices_payment_reference_not_blank
    check (payment_reference is null or char_length(trim(payment_reference)) > 0);

create index invoices_bill_to_company_id_idx on public.invoices (bill_to_company_id);
create index invoices_issued_by_company_id_idx on public.invoices (issued_by_company_id);
create index invoices_invoice_date_idx on public.invoices (invoice_date);


-- 3. Triggers. Each replaces the 0056 function of the same purpose.

-- The template must belong to the issuing company and must not be a draft; a job and a client, when both
-- are set, must match. An id that does not exist is left to the foreign keys. Applies to every role.
create or replace function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_job_client       uuid;
  v_template_company uuid;
  v_template_draft   boolean;
begin
  if new.cleaning_job_id is not null and new.client_id is not null
     and (tg_op = 'INSERT'
          or new.cleaning_job_id is distinct from old.cleaning_job_id
          or new.client_id is distinct from old.client_id) then
    select client_id into v_job_client from public.cleaning_jobs where id = new.cleaning_job_id;
    if v_job_client is not null and v_job_client <> new.client_id then
      raise exception 'invoice client % is not the client % of cleaning job %', new.client_id, v_job_client, new.cleaning_job_id
        using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.issued_by_company_id is distinct from old.issued_by_company_id
     or new.invoice_template_id is distinct from old.invoice_template_id then
    select company_id, draft into v_template_company, v_template_draft
      from public.invoice_templates where id = new.invoice_template_id;
    if v_template_company is not null and v_template_company <> new.issued_by_company_id then
      raise exception 'invoice template % does not belong to the issuing company %', new.invoice_template_id, new.issued_by_company_id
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

-- A new invoice must be a draft. After that, status moves: Draft to Sent, Draft to Void, Sent to Paid,
-- Sent to Void, Paid to Sent (unmark paid). Void is final. Applies to every role.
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
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000002'::uuid),  -- Draft to Sent
       ('20000000-0000-0000-0000-000000000001'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Draft to Void
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000003'::uuid),  -- Sent to Paid
       ('20000000-0000-0000-0000-000000000002'::uuid, '20000000-0000-0000-0000-000000000004'::uuid),  -- Sent to Void
       ('20000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000002'::uuid)   -- Paid to Sent
     ) then
    raise exception 'invoice % cannot move from status % to status %', old.id, old.invoice_status_id, new.invoice_status_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- A sent, paid or void invoice is final apart from its status, its payment details, its void reason and
-- updated_at. Only a draft can be edited. Applies to every role.
create or replace function public.invoices_block_sent_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.invoice_status_id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')  -- Sent, Paid, Void
     and (to_jsonb(new) - array['invoice_status_id', 'paid_on', 'payment_method', 'payment_reference', 'void_reason', 'updated_at'])
         is distinct from
         (to_jsonb(old) - array['invoice_status_id', 'paid_on', 'payment_method', 'payment_reference', 'void_reason', 'updated_at']) then
    raise exception 'invoice % is sent, paid or void: only its status and payment details can be changed', old.id
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

-- An invoice is never deleted, whatever its status: void it instead. Applies to every role.
create function public.invoices_block_deletes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'invoice % cannot be deleted: void it instead', old.id
    using errcode = 'restrict_violation';
end;
$$;

drop trigger invoices_block_sent_deletes on public.invoices;
drop function public.invoices_block_sent_deletes();
create trigger invoices_block_deletes
  before delete on public.invoices
  for each row execute function public.invoices_block_deletes();

-- updated_at changes on every update. The Edit page sends the value it loaded (compare-and-set, 0019).
create function public.invoices_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.invoices_set_updated_at();

-- Nobody deletes an invoice, so nobody is granted or permitted to.
revoke delete on public.invoices from authenticated;
update public.app_permissions set "delete" = false where resource = 'invoices';


-- 4. Invoice lines: what the invoice charges for. Only a draft's lines can change.
create table public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id),
  position    integer not null check (position >= 1),
  description text not null check (char_length(trim(description)) > 0),
  quantity    numeric(10, 2) not null check (quantity > 0),
  unit_price  numeric(12, 2) not null check (unit_price >= 0),
  constraint invoice_lines_invoice_id_position_key unique (invoice_id, position)
);

create index invoice_lines_invoice_id_idx on public.invoice_lines (invoice_id);

create function public.invoice_lines_block_non_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  v_status     uuid;
begin
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'a line cannot move to another invoice'
      using errcode = 'restrict_violation';
  end if;
  select invoice_status_id into v_status from public.invoices where id = v_invoice_id;
  if v_status is distinct from '20000000-0000-0000-0000-000000000001' then
    raise exception 'invoice % is not a draft: its lines cannot be changed', v_invoice_id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_lines_block_non_draft
  before insert or update or delete on public.invoice_lines
  for each row execute function public.invoice_lines_block_non_draft();

alter table public.invoice_lines enable row level security;

revoke all on public.invoice_lines from anon, authenticated;
grant select, insert, update, delete on public.invoice_lines to authenticated;

create policy invoice_lines_select
  on public.invoice_lines for select to authenticated
  using ((select public.has_permission('invoice_lines', 'read')));

create policy invoice_lines_insert
  on public.invoice_lines for insert to authenticated
  with check ((select public.has_permission('invoice_lines', 'create')));

create policy invoice_lines_update
  on public.invoice_lines for update to authenticated
  using ((select public.has_permission('invoice_lines', 'update')))
  with check ((select public.has_permission('invoice_lines', 'update')));

create policy invoice_lines_delete
  on public.invoice_lines for delete to authenticated
  using ((select public.has_permission('invoice_lines', 'delete')));

-- Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_lines', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_lines', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_lines', true, true,  true,  true);


-- 5. Functions. All are security invoker: RLS and has_permission still decide what the caller may do.

-- The prefix of a company's invoice numbers: the initials of its name without a leading "The"
-- ("The Tidy Team" gives TT). A company with no usable initials gets INV.
create function public.invoice_number_prefix(p_company_id uuid)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    (select nullif(upper(string_agg(left(w.word, 1), '' order by w.ord)), '')
       from public.companies c,
            regexp_split_to_table(regexp_replace(c.name, '^the\s+', '', 'i'), '\s+') with ordinality as w(word, ord)
      where c.id = p_company_id and w.word ~ '^[[:alnum:]]'),
    'INV')
$$;

-- Prices invoice lines for a company: each line's amount, the subtotal, the company's GST rate, the GST and
-- the total, all rounded to cents. The same function prices a preview and a save, so they cannot disagree.
-- p_lines is a JSON array of { description, quantity, unit_price }.
create function public.price_invoice_lines(p_lines jsonb, p_company_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_gst        numeric(5, 2);
  v_subtotal   numeric(12, 2);
  v_gst_amount numeric(12, 2);
  v_lines      jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as l(description text, quantity numeric, unit_price numeric)
     where l.description is null or char_length(trim(l.description)) = 0
        or l.quantity is null or round(l.quantity, 2) <= 0
        or l.unit_price is null or round(l.unit_price, 2) < 0
  ) then
    raise exception 'Every line needs a description, a quantity above 0 and a price of 0 or more' using errcode = '22023';
  end if;

  select gst_percent into v_gst from public.company_billing_details where company_id = p_company_id;
  if v_gst is null then
    raise exception 'The issuing company has no GST rate set' using errcode = '22023';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'position', l.ord,
      'description', trim(l.description),
      'quantity', round(l.quantity, 2),
      'unit_price', round(l.unit_price, 2),
      'amount', round(round(l.quantity, 2) * round(l.unit_price, 2), 2)
    ) order by l.ord), '[]'::jsonb),
    coalesce(sum(round(round(l.quantity, 2) * round(l.unit_price, 2), 2)), 0)
  into v_lines, v_subtotal
  from rows from (jsonb_to_recordset(p_lines) as (description text, quantity numeric, unit_price numeric))
         with ordinality as l(description, quantity, unit_price, ord);

  v_gst_amount := round(v_subtotal * v_gst / 100, 2);

  return jsonb_build_object(
    'gst_percent', v_gst,
    'subtotal', v_subtotal,
    'gst_amount', v_gst_amount,
    'total', v_subtotal + v_gst_amount,
    'lines', v_lines
  );
end;
$$;

-- Creates a draft invoice (p_invoice_id null) or replaces a draft's fields and lines. The number is made
-- on the first save: PREFIX-YYYYMMDD-NN. An update changes the draft only while its updated_at is still
-- p_expected_updated_at, so a stale screen cannot overwrite a newer save (0019): that raises 40001.
-- Exactly one of p_client_id and p_bill_to_company_id is set. Returns the invoice id.
create function public.save_invoice(
  p_invoice_id          uuid,
  p_expected_updated_at timestamptz,
  p_issued_by_company_id uuid,
  p_client_id           uuid,
  p_bill_to_company_id  uuid,
  p_invoice_template_id uuid,
  p_invoice_date        date,
  p_due_date            date,
  p_notes               text,
  p_lines               jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_priced jsonb;
  v_id     uuid := p_invoice_id;
  v_prefix text;
  v_date   text;
  v_number text;
begin
  if not public.has_permission('invoices', case when p_invoice_id is null then 'create' else 'update' end) then
    raise exception 'You do not have permission to save invoices' using errcode = '42501';
  end if;
  if p_invoice_date is null then
    raise exception 'An invoice needs a date' using errcode = '22023';
  end if;

  v_priced := public.price_invoice_lines(p_lines, p_issued_by_company_id);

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
      invoice_date, due_date, notes, gst_percent, subtotal, gst_amount, total
    ) values (
      p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, v_number,
      p_invoice_date, p_due_date, nullif(trim(p_notes), ''),
      (v_priced ->> 'gst_percent')::numeric, (v_priced ->> 'subtotal')::numeric,
      (v_priced ->> 'gst_amount')::numeric, (v_priced ->> 'total')::numeric
    )
    returning id into v_id;
  else
    update public.invoices
       set issued_by_company_id = p_issued_by_company_id,
           client_id = p_client_id,
           bill_to_company_id = p_bill_to_company_id,
           invoice_template_id = p_invoice_template_id,
           invoice_date = p_invoice_date,
           due_date = p_due_date,
           notes = nullif(trim(p_notes), ''),
           gst_percent = (v_priced ->> 'gst_percent')::numeric,
           subtotal = (v_priced ->> 'subtotal')::numeric,
           gst_amount = (v_priced ->> 'gst_amount')::numeric,
           total = (v_priced ->> 'total')::numeric
     where id = p_invoice_id
       and invoice_status_id = '20000000-0000-0000-0000-000000000001'
       and updated_at = p_expected_updated_at;
    if not found then
      raise exception 'That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.'
        using errcode = '40001';
    end if;
    delete from public.invoice_lines where invoice_id = v_id;
  end if;

  insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price)
  select v_id, (l ->> 'position')::integer, l ->> 'description', (l ->> 'quantity')::numeric, (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_priced -> 'lines') as l;

  return v_id;
end;
$$;

-- Draft to Sent. Locks the template the invoice uses (0018), so the invoice always renders as it was issued.
create function public.issue_invoice(p_invoice_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_template uuid;
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002'
   where id = p_invoice_id
     and invoice_status_id = '20000000-0000-0000-0000-000000000001'
  returning invoice_template_id into v_template;
  if not found then
    raise exception 'That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if not exists (select 1 from public.invoice_lines where invoice_id = p_invoice_id) then
    raise exception 'An invoice needs at least one line' using errcode = '22023';
  end if;
  update public.invoice_templates set locked = true where id = v_template and not locked;
end;
$$;

-- Draft or Sent to Void, with an optional reason. A paid invoice is unmarked first. Compare-and-set (0019).
create function public.void_invoice(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_reason             text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is null
     or p_expected_status_id not in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002') then
    raise exception 'Only a draft or sent invoice can be voided' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000004',
         void_reason = nullif(trim(p_reason), '')
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- Sent to Paid, with the date the money arrived. Compare-and-set (0019).
create function public.mark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid,
  p_paid_on            date,
  p_payment_method     text default null,
  p_payment_reference  text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'Only a sent invoice can be marked paid' using errcode = '22023';
  end if;
  -- One day of slack, because the user's date can be a day ahead of the database's.
  if p_paid_on is null or p_paid_on > current_date + 1 then
    raise exception 'The paid date is required and cannot be in the future' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000003',
         paid_on = p_paid_on,
         payment_method = nullif(trim(p_payment_method), ''),
         payment_reference = nullif(trim(p_payment_reference), '')
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- Paid back to Sent, clearing the payment details. Compare-and-set (0019).
create function public.unmark_invoice_paid(
  p_invoice_id         uuid,
  p_expected_status_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('invoices', 'update') then
    raise exception 'You do not have permission to change invoices' using errcode = '42501';
  end if;
  if p_expected_status_id is distinct from '20000000-0000-0000-0000-000000000003' then
    raise exception 'Only a paid invoice can be unmarked' using errcode = '22023';
  end if;
  update public.invoices
     set invoice_status_id = '20000000-0000-0000-0000-000000000002',
         paid_on = null,
         payment_method = null,
         payment_reference = null
   where id = p_invoice_id
     and invoice_status_id = p_expected_status_id;
  if not found then
    raise exception 'That invoice was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
end;
$$;

-- One page of the Invoices list, searched, sorted and counted in the database (same shape as get_clients).
-- Search: each word must match the invoice number or the bill-to name, ignoring case.
-- Voided invoices are left out unless p_include_void is true or p_status_ids names the Void status.
-- Sort: date, number, client, total or status (life-cycle order).
create function public.get_invoices(
  p_search       text      default null,
  p_status_ids   uuid[]    default null,
  p_include_void boolean   default false,
  p_sort_by      text      default 'date',
  p_sort_dir     text      default 'desc',
  p_page         integer   default 1,
  p_page_size    integer   default 10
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
    '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004']::uuid[];
begin
  if p_sort_by is null or p_sort_by not in ('date', 'number', 'client', 'total', 'status') then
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
           i.total, i.invoice_status_id as status_id, s.name as status_name, i.paid_on, i.updated_at
    from public.invoices i
    join public.invoice_statuses s on s.id = i.invoice_status_id
    join public.companies ic on ic.id = i.issued_by_company_id
    left join public.clients c on c.id = i.client_id
    left join public.companies bc on bc.id = i.bill_to_company_id
    where (coalesce(cardinality(p_status_ids), 0) = 0 or i.invoice_status_id = any (p_status_ids))
      and (coalesce(p_include_void, false)
           or i.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
           or i.invoice_status_id = any (coalesce(p_status_ids, array[]::uuid[])))
      and not exists (
        select 1
        from unnest(v_words) as w
        where strpos(lower(i.invoice_number), w) = 0
          and strpos(lower(coalesce(c.name, bc.name)), w) = 0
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
         f.total, f.status_id, f.status_name, f.paid_on, f.updated_at, r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

-- Only signed-in users call these; has_permission inside each one still decides.
revoke execute on function public.invoice_number_prefix(uuid) from public, anon;
grant  execute on function public.invoice_number_prefix(uuid) to authenticated;

revoke execute on function public.price_invoice_lines(jsonb, uuid) from public, anon;
grant  execute on function public.price_invoice_lines(jsonb, uuid) to authenticated;

revoke execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb) from public, anon;
grant  execute on function public.save_invoice(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb) to authenticated;

revoke execute on function public.issue_invoice(uuid) from public, anon;
grant  execute on function public.issue_invoice(uuid) to authenticated;

revoke execute on function public.void_invoice(uuid, uuid, text) from public, anon;
grant  execute on function public.void_invoice(uuid, uuid, text) to authenticated;

revoke execute on function public.mark_invoice_paid(uuid, uuid, date, text, text) from public, anon;
grant  execute on function public.mark_invoice_paid(uuid, uuid, date, text, text) to authenticated;

revoke execute on function public.unmark_invoice_paid(uuid, uuid) from public, anon;
grant  execute on function public.unmark_invoice_paid(uuid, uuid) to authenticated;

revoke execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer) from public, anon;
grant  execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer) to authenticated;
```

### Step 2. Seed 21 follows the new unique key

In `supabase/seeds/21_invoice_templates.sql`, find (line 1014):

```
on conflict (company_id, version) do nothing;
```

replace with:

```
on conflict (company_id, variant, version) do nothing;
```

### Step 3. Replace the invoices pgTAP test

Replace the whole of `supabase/tests/database/invoices.test.sql` with:

```sql
-- pgTAP: invoices, invoice_lines, the invoice functions and template variants (T3C-B73).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(89);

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
  ('c0000000-0000-0000-0000-000000000003', 'The Test Team');
-- Company 01 has a GST rate; company 02 has none (inserting a company creates its empty billing row, 0068).
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Other Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate)
values ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 50.00);
-- Templates: 01 is the one the tests use (approved, company 01); 02 belongs to company 02; 03 is a draft;
-- 04 is a second style (variant) of company 01.
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);
insert into public.invoice_templates (id, company_id, template, version)
values ('c8000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 2);
insert into public.invoice_templates (id, company_id, template, draft, variant)
values ('c8000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001', '<p>Modern</p>', false, 'modern');

-- Template variants.
select is(
  (select variant from public.invoice_templates where id = 'c8000000-0000-0000-0000-000000000001'),
  'classic',
  'a template with no variant is classic'
);
select lives_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Modern 2</p>', true, 'modern', 2)$$,
  'a second version of a variant can be added'
);
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Dup</p>', true, 'modern', 2)$$,
  '23505',
  null,
  'a company cannot have the same variant and version twice'
);
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant) values ('c0000000-0000-0000-0000-000000000001', '<p>Blank</p>', true, '  ')$$,
  '23514',
  null,
  'a variant cannot be blank'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices'::regclass),
  'invoices has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_lines'::regclass),
  'invoice_lines has RLS enabled'
);

select is(
  public.invoice_number_prefix('c0000000-0000-0000-0000-000000000001'),
  'TC',
  'the number prefix is the initials of the company name'
);
select is(
  public.invoice_number_prefix('c0000000-0000-0000-0000-000000000003'),
  'TT',
  'a leading The is left out of the prefix'
);
select is(
  public.invoice_number_prefix('99999999-9999-9999-9999-999999999999'),
  'INV',
  'an unknown company gets the INV prefix'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoices$$,
  '42501',
  null,
  'anon is denied select on invoices'
);
select throws_ok(
  $$select count(*) from public.invoice_lines$$,
  '42501',
  null,
  'anon is denied select on invoice_lines'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select throws_ok(
  $$select public.price_invoice_lines('[]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'pricing needs at least one line'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 0, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'a line quantity must be above 0'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": " ", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'a line needs a description'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000002')$$,
  '22023',
  null,
  'pricing needs the issuing company to have a GST rate'
);
select is(
  public.price_invoice_lines('[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb, 'c0000000-0000-0000-0000-000000000001') - 'lines',
  '{"gst_percent": 5.00, "subtotal": 250.50, "gst_amount": 12.53, "total": 263.03}'::jsonb,
  'pricing returns the subtotal, GST and total rounded to cents'
);

-- save_invoice creates a draft invoice with its lines, number and totals.
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-15', ' First note ',
      '[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb)$$,
  'an Admin can create an invoice with save_invoice'
);
select is(
  (select invoice_number from public.invoices where notes = 'First note'),
  'TC-20261201-01',
  'the first invoice of a company and day is number 01'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261201-01'),
  '20000000-0000-0000-0000-000000000001'::uuid,
  'a saved invoice is a draft'
);
select is(
  (select (subtotal, gst_percent, gst_amount, total)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(250.50,5.00,12.53,263.03)',
  'the invoice stores the computed totals'
);
select is(
  (select count(*) from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'the invoice has its two lines'
);
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Subcontract", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  'an invoice can bill a company'
);
select is(
  (select invoice_number from public.invoices where bill_to_company_id = 'c0000000-0000-0000-0000-000000000002'),
  'TC-20261201-02',
  'the second invoice of the day is number 02'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Both", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'an invoice cannot bill a client and a company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "None", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'an invoice must bill a client or a company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Self", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'a company cannot bill itself'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000002', '2026-12-01', null, null,
      '[{"description": "Wrong template", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'the template must belong to the issuing company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000003', '2026-12-01', null, null,
      '[{"description": "Draft template", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'a draft template cannot be used for an invoice'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-10', '2026-12-01', null,
      '[{"description": "Due early", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'the due date cannot be before the invoice date'
);

-- Updating a draft: compare-and-set on updated_at, lines replaced.
select throws_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '2000-01-01 00:00:00+00', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, 'Stale', '[{"description": "Only", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '40001',
  null,
  'a stale save is refused'
);
select lives_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'), 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000004', '2026-12-01', null, 'Edited', '[{"description": "Only", "quantity": 3, "unit_price": 20}]'::jsonb)$$,
  'a draft can be saved again with the updated_at it was loaded with'
);
select is(
  (select (notes, total, invoice_number)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(Edited,63.00,TC-20261201-01)',
  'the edit changed the notes and total and kept the number'
);
select is(
  (select count(*) from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  1::bigint,
  'the edit replaced the lines'
);
select is(
  (select invoice_template_id from public.invoices where invoice_number = 'TC-20261201-01'),
  'c8000000-0000-0000-0000-000000000004'::uuid,
  'the edit changed the template (style)'
);

-- get_invoices.
select is(
  (select count(*) from public.get_invoices('TC-')),
  2::bigint,
  'the list returns both invoices'
);
select is(
  (select total_count from public.get_invoices('TC-', null, false, 'number', 'asc', 1, 1)),
  2::bigint,
  'the list reports the total count with a page of one'
);
select is(
  (select invoice_number from public.get_invoices('other', null, false, 'date', 'desc', 1, 10)),
  null,
  'a search with no match returns nothing'
);
select is(
  (select bill_to_name || '/' || bill_to_kind from public.get_invoices('TC-20261201-02', null, false, 'date', 'desc', 1, 10)),
  'Test Co 2/company',
  'a search by number finds a company-billed invoice'
);
select is(
  (select bill_to_name || '/' || bill_to_kind from public.get_invoices('test client', null, false, 'date', 'desc', 1, 10)),
  'Test Client/client',
  'a search by bill-to name finds a client-billed invoice'
);
select throws_ok(
  $$select * from public.get_invoices(null, null, false, 'bogus', 'asc', 1, 10)$$,
  '22023',
  null,
  'an invalid sort column is refused'
);

-- issue_invoice: Draft to Sent, locks the template.
select lives_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  'an Admin can issue a draft invoice'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261201-01'),
  '20000000-0000-0000-0000-000000000002'::uuid,
  'the issued invoice is Sent'
);
select is(
  (select locked from public.invoice_templates where id = 'c8000000-0000-0000-0000-000000000004'),
  true,
  'issuing locked the template'
);
select throws_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  '40001',
  null,
  'a sent invoice cannot be issued again'
);
select throws_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'), 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000004', '2026-12-01', null, 'Late edit', '[{"description": "Late", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '40001',
  null,
  'a sent invoice cannot be saved'
);
select throws_ok(
  $$update public.invoices set notes = 'Direct edit' where invoice_number = 'TC-20261201-01'$$,
  '23001',
  null,
  'a sent invoice cannot be edited directly'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price) values ((select id from public.invoices where invoice_number = 'TC-20261201-01'), 5, 'Late line', 1, 1)$$,
  '23001',
  null,
  'a line cannot be added to a sent invoice'
);
select throws_ok(
  $$delete from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')$$,
  '23001',
  null,
  'a line cannot be deleted from a sent invoice'
);

-- mark_invoice_paid and unmark_invoice_paid.
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000001', current_date)$$,
  '22023',
  null,
  'only a sent invoice can be marked paid'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date + 5)$$,
  '22023',
  null,
  'the paid date cannot be in the future'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', null)$$,
  '22023',
  null,
  'the paid date is required'
);
select lives_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date, ' Bank transfer ', 'REF-1')$$,
  'an Admin can mark a sent invoice paid'
);
select is(
  (select (invoice_status_id, paid_on = current_date, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000003,t,"Bank transfer",REF-1)',
  'marking paid sets the status and the payment details'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date)$$,
  '40001',
  null,
  'a stale mark paid is refused'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000003', 'Oops')$$,
  '22023',
  null,
  'a paid invoice cannot be voided'
);
select throws_ok(
  $$select public.unmark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000002')$$,
  '22023',
  null,
  'only a paid invoice can be unmarked'
);
select lives_ok(
  $$select public.unmark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000003')$$,
  'an Admin can unmark a paid invoice'
);
select is(
  (select (invoice_status_id, paid_on, payment_method, payment_reference)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000002,,,)',
  'unmarking sets Sent and clears the payment details'
);

-- void_invoice.
select lives_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', ' Wrong client ')$$,
  'an Admin can void a sent invoice'
);
select is(
  (select (invoice_status_id, void_reason)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000004,"Wrong client")',
  'voiding sets the status and the reason'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002')$$,
  '40001',
  null,
  'a void invoice cannot be voided again'
);
select lives_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000001')$$,
  'an Admin can void a draft invoice'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000004')$$,
  '22023',
  null,
  'a void invoice cannot be voided with Void as the expected status'
);

-- The list hides void invoices unless asked.
select is(
  (select count(*) from public.get_invoices('TC-')),
  0::bigint,
  'void invoices are not in the list by default'
);
select is(
  (select count(*) from public.get_invoices('TC-', null, true)),
  2::bigint,
  'include void brings them back'
);
select is(
  (select count(*) from public.get_invoices('TC-', array['20000000-0000-0000-0000-000000000004']::uuid[])),
  2::bigint,
  'filtering by the Void status shows them'
);

-- Nobody deletes an invoice.
select throws_ok(
  $$delete from public.invoices where invoice_number = 'TC-20261201-02'$$,
  '42501',
  null,
  'an Admin cannot delete an invoice'
);
reset role;
select throws_ok(
  $$delete from public.invoices where invoice_number = 'TC-20261201-02'$$,
  '23001',
  null,
  'not even the table owner can delete an invoice'
);

-- Void is final.
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002', paid_on = null where invoice_number = 'TC-20261201-01'$$,
  '23514',
  null,
  'a void invoice cannot move to another status'
);

-- Constraints as owner.
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where invoice_number = 'TC-20261201-01'$$,
  '23514',
  null,
  'a void invoice cannot be marked paid (status move)'
);
select lives_ok(
  $$insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number)
    values ('c9000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  'a draft invoice can be inserted directly'
);
select throws_ok(
  $$insert into public.invoices (issued_by_company_id, client_id, invoice_template_id, invoice_number) values ('c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  '23505',
  null,
  'an invoice number is unique'
);
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'a draft cannot skip to Paid'
);
select throws_ok(
  $$update public.invoices set payment_method = 'Cash' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'payment details need a paid date'
);
select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, issued_by_company_id, invoice_template_id, invoice_number) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-02')$$,
  '23514',
  null,
  'an invoice client must be the client of its cleaning job'
);
select throws_ok(
  $$insert into public.invoices (client_id, issued_by_company_id, invoice_status_id, invoice_template_id, invoice_number) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-03')$$,
  '23514',
  null,
  'a new invoice must be a draft'
);

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoices) >= 1,
  'a User can read invoices'
);
select ok(
  (select count(*) from public.invoice_lines) >= 1,
  'a User can read invoice lines'
);
select ok(
  (select count(*) from public.get_invoices(null, null, true)) >= 1,
  'a User can use the invoice list'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null, '[{"description": "X", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '42501',
  null,
  'a User cannot save an invoice'
);
select throws_ok(
  $$select public.issue_invoice('c9000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot issue an invoice'
);
select throws_ok(
  $$select public.void_invoice('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot void an invoice'
);
select throws_ok(
  $$select public.mark_invoice_paid('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', current_date)$$,
  '42501',
  null,
  'a User cannot mark an invoice paid'
);
select throws_ok(
  $$select public.unmark_invoice_paid('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'a User cannot unmark an invoice paid'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price) values ('c9000000-0000-0000-0000-000000000001', 1, 'X', 1, 1)$$,
  '42501',
  null,
  'a User cannot insert an invoice line'
);
select lives_ok(
  $$update public.invoices set notes = 'User edit'$$,
  'a User update is silently filtered by RLS'
);
reset role;

select is(
  (select count(*) from public.invoices where notes = 'User edit'),
  0::bigint,
  'the User update changed nothing'
);

-- Permissions: nobody may delete invoices; lines follow the usual matrix.
select is(
  (select count(*) from public.app_permissions where resource = 'invoices' and "delete"),
  0::bigint,
  'no role may delete invoices'
);
select is(
  (select count(*) from public.app_permissions where resource = 'invoice_lines'),
  3::bigint,
  'invoice_lines has a permission row for each role'
);

select * from finish();
rollback;
```

**Gate (steps 1 to 3):**

```bash
pnpm db:reset && pnpm test:db
```

**Expect:** `db:reset` finishes without an error (it also regenerates `src/types/database.types.ts`); `pnpm test:db` ends with `Result: PASS` and every file `ok`, including `invoices.test.sql` with 89 assertions. If a test file other than `invoices.test.sql` fails, stop and report.

### Step 4. Commit the schema (phase 1)

```bash
git add supabase/migrations/0078_invoices_billing.sql supabase/seeds/21_invoice_templates.sql supabase/tests/database/invoices.test.sql
git commit
```

Subject and footer are in "Conventional commits" below. Do not stage `src/types/database.types.ts` here.

### Step 5. Demo invoices

Create `supabase/seeds/23_invoices.sql`:

```sql
-- Local development seed: invoices. NEVER run against a hosted project.

-- Demo invoices issued by The Tidy Team, one per status (Draft, Sent, Paid, Void), so the Invoices list has
-- every status to show. Two bill a client and one bills a subcontractor company. Needs 02_companies.sql,
-- 08_clients.sql, 20_invoice_statuses.sql, 21_invoice_templates.sql and 22_company_billing_details.sql
-- (The Tidy Team's GST rate is 10%). The amounts are invented for local development.
-- An invoice is inserted as a draft with its lines, then moved to its status the way the app does.
-- Safe to run more than once: each step only acts on an invoice that is still in the status it expects.

-- 1. The invoices, all drafts.
insert into public.invoices (
  id, issued_by_company_id, client_id, bill_to_company_id, invoice_template_id, invoice_number,
  invoice_date, due_date, notes, gst_percent, subtotal, gst_amount, total
)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.client_id::uuid, v.bill_to_company_id::uuid, t.id, v.invoice_number,
       v.invoice_date::date, v.due_date::date, v.notes, 10, v.subtotal, v.gst_amount, v.subtotal + v.gst_amount
from (values
  ('f1000000-0000-0000-0000-000000000001', 'TT-20261201-01', '2026-12-01', '2026-12-15', null,
   'd0000000-0000-0000-0000-000000000001', null, 240.00, 24.00),
  ('f1000000-0000-0000-0000-000000000002', 'TT-20261115-01', '2026-11-15', '2026-11-29', 'Weekly cleans for November.',
   null, 'b0000000-0000-0000-0000-000000000002', 340.00, 34.00),
  ('f1000000-0000-0000-0000-000000000003', 'TT-20261101-01', '2026-11-01', '2026-11-15', 'Thank you for your business.',
   'd0000000-0000-0000-0000-000000000002', null, 650.00, 65.00),
  ('f1000000-0000-0000-0000-000000000004', 'TT-20261020-01', '2026-10-20', null, null,
   'e1000000-0000-0000-0000-000000000002', null, 180.00, 18.00)
) as v(id, invoice_number, invoice_date, due_date, notes, client_id, bill_to_company_id, subtotal, gst_amount)
join public.invoice_templates t
  on t.company_id = 'b0000000-0000-0000-0000-000000000001' and t.variant = 'classic' and t.version = 1 and not t.draft
on conflict (id) do nothing;

-- 2. Their lines. Only a draft takes lines, so a re-run adds none to an invoice that has moved on.
insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price)
select v.invoice_id::uuid, v.position, v.description, v.quantity, v.unit_price
from (values
  ('f1000000-0000-0000-0000-000000000001', 1, 'Regular clean, 2 BR', 2.00, 120.00),
  ('f1000000-0000-0000-0000-000000000002', 1, 'Weekly clean, subcontracted', 4.00, 85.00),
  ('f1000000-0000-0000-0000-000000000003', 1, 'Move-out clean, 4 BR', 1.00, 500.00),
  ('f1000000-0000-0000-0000-000000000003', 2, 'Oven and fridge', 1.00, 150.00),
  ('f1000000-0000-0000-0000-000000000004', 1, 'Regular clean, 1 BR', 1.00, 180.00)
) as v(invoice_id, position, description, quantity, unit_price)
where exists (
  select 1 from public.invoices i
  where i.id = v.invoice_id::uuid and i.invoice_status_id = '20000000-0000-0000-0000-000000000001'  -- Draft
)
on conflict (invoice_id, position) do nothing;

-- 3. Move them on: 02 and 03 are sent, 03 is paid, 04 is sent then voided. 01 stays a draft.
update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002'  -- Sent
 where id in ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000004')
   and invoice_status_id = '20000000-0000-0000-0000-000000000001';  -- Draft

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000003',  -- Paid
       paid_on = '2026-11-10', payment_method = 'Bank transfer', payment_reference = 'EFT-0001'
 where id = 'f1000000-0000-0000-0000-000000000003'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent

update public.invoices
   set invoice_status_id = '20000000-0000-0000-0000-000000000004',  -- Void
       void_reason = 'Raised for the wrong client.'
 where id = 'f1000000-0000-0000-0000-000000000004'
   and invoice_status_id = '20000000-0000-0000-0000-000000000002';  -- Sent
```

In `supabase/config.jsonc`, find:

```
        "./seeds/22_company_billing_details.sql"
      ]
```

replace with:

```
        "./seeds/22_company_billing_details.sql",
        "./seeds/23_invoices.sql"
      ]
```

Create `supabase/tests/database/invoices_seed.test.sql`:

```sql
-- pgTAP: invoice seed (T3C-B73). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is(
  (select count(*) from public.invoices where invoice_number like 'TT-%' and issued_by_company_id = 'b0000000-0000-0000-0000-000000000001'),
  4::bigint,
  'seed creates four invoices issued by The Tidy Team'
);

select is(
  (select count(distinct invoice_status_id) from public.invoices where id::text like 'f1000000-%'),
  4::bigint,
  'the seeded invoices cover every status'
);

select is(
  (select count(*) from public.invoices where id::text like 'f1000000-%' and bill_to_company_id is not null),
  1::bigint,
  'one seeded invoice bills a subcontractor company'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and i.subtotal <> (select sum(round(l.quantity * l.unit_price, 2)) from public.invoice_lines l where l.invoice_id = i.id)),
  0::bigint,
  'every seeded subtotal is the sum of its lines'
);

select is(
  (select count(*) from public.invoices i where i.id::text like 'f1000000-%'
     and (i.gst_amount <> round(i.subtotal * i.gst_percent / 100, 2) or i.total <> i.subtotal + i.gst_amount)),
  0::bigint,
  'every seeded total is the subtotal plus GST'
);

select is(
  (select (paid_on, payment_method)::text from public.invoices where id = 'f1000000-0000-0000-0000-000000000003'),
  '(2026-11-10,"Bank transfer")',
  'the paid invoice has its payment details'
);

select is(
  (select void_reason from public.invoices where id = 'f1000000-0000-0000-0000-000000000004'),
  'Raised for the wrong client.',
  'the void invoice has its reason'
);

select * from finish();
rollback;
```

**Gate:**

```bash
pnpm db:reset && pnpm test:db
```

**Expect:** both succeed; `invoices_seed.test.sql` reports 7 assertions `ok`; the whole run ends `Result: PASS`.

### Step 6. Commit the seed (phase 2)

```bash
git add supabase/seeds/23_invoices.sql supabase/config.jsonc supabase/tests/database/invoices_seed.test.sql
git commit
```

Only the seed path is edited in `supabase/config.jsonc` so far; the functions block comes in step 7.

### Step 7. The render-invoice function

Create these five files.

`supabase/functions/render-invoice/view.ts`:

```ts
// Pure helpers for the render-invoice edge function: turn an invoice into the values the template
// placeholders need (docs/architecture/0018-Invoice-Templates.md). No imports, so it runs anywhere.

export interface Address {
  address_line_1: string | null
  address_line_2: string | null
  city: string | null
  province_state: string | null
  postal_code: string | null
  country_code: string | null
}

export interface RenderLine {
  description: string
  quantity: number
  unit_price: number
  amount: number
}

export interface RenderInput {
  // null for a draft that has no number yet.
  invoiceNumber: string | null
  // 'YYYY-MM-DD'
  invoiceDate: string
  dueDate: string | null
  notes: string | null
  voided: boolean
  issuer: { name: string; invoiceEmail: string | null; address: Address | null }
  billTo: { name: string; address: Address | null }
  gstPercent: number
  subtotal: number
  gstAmount: number
  total: number
  lines: RenderLine[]
  paid: { paidOn: string; method: string | null; reference: string | null } | null
  // Where the company's asset folder is served from, without a trailing slash.
  assetsUrl: string
}

const LOCALE = 'en-CA'
const CURRENCY = 'CAD'

export const NUMBER_PLACEHOLDER = 'Invoice #'

export function formatMoney(value: number): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY }).format(value)
}

// '2026-12-01' becomes 'December 1, 2026'. The date has no time zone, so it is read as UTC and printed as UTC.
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

// '2' stays '2' and '1.50' becomes '1.5'.
export function formatQuantity(value: number): string {
  return String(Number(value))
}

export function formatAddress(address: Address | null): string {
  if (!address) return ''
  return [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.province_state,
    address.postal_code,
    address.country_code,
  ]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(', ')
}

// The placeholders 0018 lists, plus the three older ones (line_items, property_address, service_date) that
// the templates of the other companies still use. Money and dates are already formatted. A section
// ({{#notes}}, {{#paid}}) is false when there is nothing to show.
export function buildView(input: RenderInput): Record<string, unknown> {
  const lines = input.lines.map((line) => ({
    description: line.description,
    quantity: formatQuantity(line.quantity),
    unit_price: formatMoney(line.unit_price),
    amount: formatMoney(line.amount),
  }))

  return {
    company_name: input.issuer.name,
    company_address: formatAddress(input.issuer.address),
    invoice_number: input.invoiceNumber ?? '',
    // For <title>: a draft with no number names its PDF "Invoice #".
    invoice_title: input.invoiceNumber ?? NUMBER_PLACEHOLDER,
    date_today: formatDate(input.invoiceDate),
    due_date: input.dueDate ? formatDate(input.dueDate) : '',
    client_full_name: input.billTo.name,
    bill_to_address: formatAddress(input.billTo.address),
    invoice_email: input.issuer.invoiceEmail ?? '',
    gst_percent: String(Number(input.gstPercent)),
    subtotal: formatMoney(input.subtotal),
    gst_amount: formatMoney(input.gstAmount),
    total_due: formatMoney(input.total),
    lines,
    line_items: lines.map((line) => `${line.description}: ${line.amount}`).join('\n'),
    notes: input.notes && input.notes.trim().length > 0 ? input.notes : false,
    paid: input.paid
      ? {
          paid_on: formatDate(input.paid.paidOn),
          payment_method: input.paid.method ?? '',
          payment_reference: input.paid.reference ?? '',
        }
      : false,
    voided: input.voided,
    assets_url: input.assetsUrl,
    property_address: '',
    service_date: '',
  }
}

// A template may not use {{{name}}} or {{&name}}: those print a value without escaping it.
const UNESCAPED = /\{\{\{|\{\{&/

export function hasUnescapedPlaceholder(template: string): boolean {
  return UNESCAPED.test(template)
}
```

`supabase/functions/render-invoice/render.ts`:

```ts
import Mustache from 'npm:mustache@4.2.0'
import { buildView, hasUnescapedPlaceholder, type RenderInput } from './view.ts'

export class UnsafeTemplateError extends Error {}

// Fills the template with the invoice. {{name}} is HTML-escaped by Mustache; {{#lines}}...{{/lines}} repeats
// for each line; {{#notes}}, {{#paid}} and {{#voided}} show only when set.
export function renderInvoice(template: string, input: RenderInput): string {
  if (hasUnescapedPlaceholder(template)) {
    throw new UnsafeTemplateError('The template uses {{{ }}} or {{& }}, which are not allowed')
  }
  return Mustache.render(template, buildView(input))
}
```

`supabase/functions/render-invoice/index.ts`:

```ts
// render-invoice edge function (T3C-B73).
// - The gateway verifies the caller's JWT (verify_jwt = true in config.jsonc), and the function reads with
//   that same token, so row level security decides what the caller can see.
// - POST { invoice_id } renders a saved invoice as it was issued (its stored template, lines and totals).
// - POST { draft } renders an unsaved invoice for the live preview. The draft is
//   { issued_by_company_id, client_id | null, bill_to_company_id | null, variant, invoice_date, due_date,
//     notes, lines: [{ description, quantity, unit_price }] }. Totals come from the database function
//   price_invoice_lines, the same one a save uses.
// - Returns { html }: the template with every placeholder filled.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { renderInvoice, UnsafeTemplateError } from './render.ts'
import type { Address, RenderInput, RenderLine } from './view.ts'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'
const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// deno-lint-ignore no-explicit-any
type Db = SupabaseClient<any, 'public', any>

export function assetsBaseUrl(companyId: string): string {
  const base = Deno.env.get('ASSETS_PUBLIC_URL') ?? Deno.env.get('SUPABASE_URL') ?? ''
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/invoice-assets/${companyId}`
}

async function billingDetails(db: Db, companyId: string) {
  const { data, error } = await db
    .from('company_billing_details')
    .select(
      'invoice_email, address_line_1, address_line_2, city, province_state, postal_code, country_code',
    )
    .eq('company_id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  const address: Address | null = data
    ? {
        address_line_1: data.address_line_1,
        address_line_2: data.address_line_2,
        city: data.city,
        province_state: data.province_state,
        postal_code: data.postal_code,
        country_code: data.country_code,
      }
    : null
  return { invoiceEmail: (data?.invoice_email as string | null) ?? null, address }
}

async function companyName(db: Db, companyId: string): Promise<string> {
  const { data, error } = await db
    .from('companies')
    .select('name')
    .eq('id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!data) throw new HttpError(404, 'company not found')
  return data.name as string
}

async function clientName(db: Db, clientId: string): Promise<string> {
  const { data, error } = await db.from('clients').select('name').eq('id', clientId).maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!data) throw new HttpError(404, 'client not found')
  return data.name as string
}

interface Rendered {
  template: string
  input: RenderInput
}

async function loadSaved(db: Db, invoiceId: string): Promise<Rendered> {
  const { data: inv, error } = await db
    .from('invoices')
    .select('*, invoice_lines(*), invoice_templates(template)')
    .eq('id', invoiceId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!inv) throw new HttpError(404, 'invoice not found')

  const issuerId = inv.issued_by_company_id as string
  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = inv.client_id
    ? { name: await clientName(db, inv.client_id), address: null }
    : {
        name: await companyName(db, inv.bill_to_company_id),
        address: (await billingDetails(db, inv.bill_to_company_id)).address,
      }

  const lines = [...(inv.invoice_lines as Array<Record<string, number | string>>)]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((l): RenderLine => ({
      description: String(l.description),
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price),
      amount: Math.round(Number(l.quantity) * Number(l.unit_price) * 100) / 100,
    }))

  return {
    template: (inv.invoice_templates as { template: string }).template,
    input: {
      invoiceNumber: inv.invoice_number,
      invoiceDate: inv.invoice_date,
      dueDate: inv.due_date,
      notes: inv.notes,
      voided: inv.invoice_status_id === VOID_STATUS_ID,
      issuer: {
        name: await companyName(db, issuerId),
        invoiceEmail: issuerBilling.invoiceEmail,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(inv.gst_percent),
      subtotal: Number(inv.subtotal),
      gstAmount: Number(inv.gst_amount),
      total: Number(inv.total),
      lines,
      paid:
        inv.invoice_status_id === PAID_STATUS_ID && inv.paid_on
          ? { paidOn: inv.paid_on, method: inv.payment_method, reference: inv.payment_reference }
          : null,
      assetsUrl: assetsBaseUrl(issuerId),
    },
  }
}

function asId(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || !UUID_PATTERN.test(value))
    throw new HttpError(400, `${field} must be a uuid`)
  return value
}

async function loadDraft(db: Db, draft: Record<string, unknown>): Promise<Rendered> {
  const issuerId = asId(draft.issued_by_company_id, 'issued_by_company_id')
  const clientId = asId(draft.client_id, 'client_id')
  const billToCompanyId = asId(draft.bill_to_company_id, 'bill_to_company_id')
  if (!issuerId) throw new HttpError(400, 'issued_by_company_id is required')
  if ((clientId === null) === (billToCompanyId === null)) {
    throw new HttpError(400, 'set exactly one of client_id and bill_to_company_id')
  }
  if (typeof draft.variant !== 'string' || draft.variant.trim() === '')
    throw new HttpError(400, 'variant is required')
  if (typeof draft.invoice_date !== 'string' || !DATE_PATTERN.test(draft.invoice_date)) {
    throw new HttpError(400, 'invoice_date must be YYYY-MM-DD')
  }
  if (
    draft.due_date != null &&
    (typeof draft.due_date !== 'string' || !DATE_PATTERN.test(draft.due_date))
  ) {
    throw new HttpError(400, 'due_date must be YYYY-MM-DD')
  }

  const { data: priced, error: priceError } = await db.rpc('price_invoice_lines', {
    p_lines: draft.lines,
    p_company_id: issuerId,
  })
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)

  const { data: tpl, error: tplError } = await db
    .from('invoice_templates')
    .select('template')
    .eq('company_id', issuerId)
    .eq('variant', draft.variant)
    .eq('draft', false)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (tplError) throw new HttpError(500, tplError.message)
  if (!tpl) throw new HttpError(404, 'no approved template for that company and variant')

  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = clientId
    ? { name: await clientName(db, clientId), address: null }
    : {
        name: await companyName(db, billToCompanyId as string),
        address: (await billingDetails(db, billToCompanyId as string)).address,
      }

  return {
    template: tpl.template as string,
    input: {
      invoiceNumber: null,
      invoiceDate: draft.invoice_date,
      dueDate: (draft.due_date as string | null | undefined) ?? null,
      notes: typeof draft.notes === 'string' ? draft.notes : null,
      voided: false,
      issuer: {
        name: await companyName(db, issuerId),
        invoiceEmail: issuerBilling.invoiceEmail,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(priced.gst_percent),
      subtotal: Number(priced.subtotal),
      gstAmount: Number(priced.gst_amount),
      total: Number(priced.total),
      lines: (priced.lines as RenderLine[]).map((l) => ({
        description: l.description,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price),
        amount: Number(l.amount),
      })),
      paid: null,
      assetsUrl: assetsBaseUrl(issuerId),
    },
  }
}

export type DbFactory = (authorization: string) => Db

function defaultDb(authorization: string): Db {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
}

export async function handler(req: Request, makeDb: DbFactory = defaultDb): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method not allowed' })
  }

  const authorization = req.headers.get('Authorization')
  if (!authorization) return json(401, { error: 'missing authorization' })

  const body: unknown = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return json(400, { error: 'body must be a JSON object' })
  const { invoice_id: invoiceId, draft } = body as Record<string, unknown>

  try {
    const db = makeDb(authorization)
    let loaded: Rendered
    if (typeof invoiceId === 'string') {
      if (!UUID_PATTERN.test(invoiceId)) return json(400, { error: 'invoice_id must be a uuid' })
      loaded = await loadSaved(db, invoiceId)
    } else if (draft && typeof draft === 'object') {
      loaded = await loadDraft(db, draft as Record<string, unknown>)
    } else {
      return json(400, { error: 'send invoice_id or draft' })
    }
    return json(200, { html: renderInvoice(loaded.template, loaded.input) })
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message })
    if (err instanceof UnsafeTemplateError) return json(422, { error: err.message })
    return json(500, { error: 'could not render the invoice' })
  }
}

if (import.meta.main) {
  Deno.serve((req) => handler(req))
}
```

`supabase/functions/render-invoice/view.test.ts`:

```ts
// Run with: deno test --allow-env --allow-net supabase/functions/render-invoice/
import { assertEquals, assertStringIncludes, assertThrows } from 'jsr:@std/assert@1'
import { renderInvoice, UnsafeTemplateError } from './render.ts'
import {
  buildView,
  formatAddress,
  formatDate,
  formatMoney,
  formatQuantity,
  hasUnescapedPlaceholder,
  type RenderInput,
} from './view.ts'

function input(overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    invoiceNumber: 'TT-20261201-01',
    invoiceDate: '2026-12-01',
    dueDate: '2026-12-15',
    notes: null,
    voided: false,
    issuer: {
      name: 'The Tidy Team',
      invoiceEmail: 'billing@tidyteam.test',
      address: {
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P 1A1',
        country_code: 'CA',
      },
    },
    billTo: { name: 'Ellen Park', address: null },
    gstPercent: 5,
    subtotal: 250.5,
    gstAmount: 12.53,
    total: 263.03,
    lines: [
      { description: 'Regular clean', quantity: 2, unit_price: 100, amount: 200 },
      { description: 'Oven <b>', quantity: 1.5, unit_price: 33.67, amount: 50.5 },
    ],
    paid: null,
    assetsUrl: 'http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/abc',
    ...overrides,
  }
}

Deno.test('formatMoney prints Canadian dollars', () => {
  assertEquals(formatMoney(263.03), '$263.03')
  assertEquals(formatMoney(1234.5), '$1,234.50')
})

Deno.test('formatDate prints a long date without moving the day', () => {
  assertEquals(formatDate('2026-12-01'), 'December 1, 2026')
  assertEquals(formatDate('2026-01-31'), 'January 31, 2026')
})

Deno.test('formatQuantity drops trailing zeros', () => {
  assertEquals(formatQuantity(2), '2')
  assertEquals(formatQuantity(1.5), '1.5')
})

Deno.test('formatAddress joins the parts that are set', () => {
  assertEquals(formatAddress(null), '')
  assertEquals(formatAddress(input().issuer.address), '1 Main St, Calgary, AB, T2P 1A1, CA')
})

Deno.test('buildView formats the values and shows sections only when set', () => {
  const view = buildView(input())
  assertEquals(view.invoice_number, 'TT-20261201-01')
  assertEquals(view.total_due, '$263.03')
  assertEquals(view.gst_percent, '5')
  assertEquals(view.notes, false)
  assertEquals(view.paid, false)
  assertEquals(view.voided, false)
  assertEquals((view.lines as unknown[]).length, 2)
})

Deno.test('buildView shows a placeholder number for an unsaved draft', () => {
  assertEquals(buildView(input({ invoiceNumber: null })).invoice_number, '')
  assertEquals(buildView(input({ invoiceNumber: null })).invoice_title, 'Invoice #')
})

Deno.test('hasUnescapedPlaceholder finds triple braces and ampersand tags', () => {
  assertEquals(hasUnescapedPlaceholder('<p>{{{notes}}}</p>'), true)
  assertEquals(hasUnescapedPlaceholder('<p>{{&notes}}</p>'), true)
  assertEquals(hasUnescapedPlaceholder('<p>{{notes}}</p>'), false)
})

Deno.test('renderInvoice repeats the line section and escapes values', () => {
  const html = renderInvoice(
    '<title>{{invoice_number}}</title>{{#lines}}<tr><td>{{description}}</td><td>{{quantity}}</td><td>{{unit_price}}</td><td>{{amount}}</td></tr>{{/lines}}',
    input(),
  )
  assertStringIncludes(html, '<title>TT-20261201-01</title>')
  assertStringIncludes(html, '<td>Regular clean</td><td>2</td><td>$100.00</td><td>$200.00</td>')
  assertStringIncludes(html, '<td>Oven &lt;b&gt;</td><td>1.5</td>')
  assertEquals(html.includes('{{'), false)
})

Deno.test('renderInvoice shows notes, paid and void sections only when set', () => {
  const template =
    '{{#notes}}[N:{{notes}}]{{/notes}}{{#paid}}[P:{{paid_on}}|{{payment_method}}|{{payment_reference}}]{{/paid}}{{#voided}}[VOID]{{/voided}}'
  assertEquals(renderInvoice(template, input()), '')
  assertEquals(
    renderInvoice(
      template,
      input({
        notes: 'Thanks',
        voided: true,
        paid: { paidOn: '2026-12-05', method: 'Bank transfer', reference: 'REF-1' },
      }),
    ),
    '[N:Thanks][P:December 5, 2026|Bank transfer|REF-1][VOID]',
  )
})

Deno.test('renderInvoice fills the legacy placeholders', () => {
  const html = renderInvoice(
    '{{line_items}}|{{property_address}}|{{service_date}}|{{client_full_name}}',
    input(),
  )
  assertEquals(html, 'Regular clean: $200.00\nOven &lt;b&gt;: $50.50|||Ellen Park')
})

Deno.test('renderInvoice refuses a template with an unescaped placeholder', () => {
  assertThrows(() => renderInvoice('{{{notes}}}', input()), UnsafeTemplateError)
})
```

`supabase/functions/render-invoice/index.test.ts`:

```ts
// Run with: deno test --allow-env --allow-net supabase/functions/render-invoice/
// No database: the handler is given a stub client.
import { assertEquals } from 'jsr:@std/assert@1'
import { handler } from './index.ts'

function post(
  body: unknown,
  headers: Record<string, string> = { Authorization: 'Bearer test' },
): Request {
  return new Request('http://localhost/render-invoice', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

// deno-lint-ignore no-explicit-any
const noDb = (() => {
  throw new Error('the database must not be used')
}) as any

Deno.test('OPTIONS answers the CORS preflight', async () => {
  const res = await handler(
    new Request('http://localhost/render-invoice', { method: 'OPTIONS' }),
    noDb,
  )
  assertEquals(res.status, 204)
})

Deno.test('GET is refused', async () => {
  const res = await handler(new Request('http://localhost/render-invoice'), noDb)
  assertEquals(res.status, 405)
})

Deno.test('a request without an Authorization header is refused', async () => {
  const res = await handler(post({ invoice_id: 'x' }, {}), noDb)
  assertEquals(res.status, 401)
})

Deno.test('a body with neither invoice_id nor draft is refused', async () => {
  const res = await handler(post({}), () => ({}) as never)
  assertEquals(res.status, 400)
})

Deno.test('an invoice_id that is not a uuid is refused', async () => {
  const res = await handler(post({ invoice_id: 'nope' }), () => ({}) as never)
  assertEquals(res.status, 400)
})

Deno.test('a draft that sets both a client and a company is refused', async () => {
  const id = '00000000-0000-0000-0000-000000000001'
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: id,
        client_id: id,
        bill_to_company_id: id,
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    () => ({}) as never,
  )
  assertEquals(res.status, 400)
})

function fakeDb(tables: Record<string, unknown>, rpcResult?: unknown) {
  return () =>
    ({
      from(table: string) {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
        }
        return chain
      },
      rpc: async () => ({ data: rpcResult, error: null }),
    }) as never
}

const ISSUER = '00000000-0000-0000-0000-0000000000a1'
const CLIENT = '00000000-0000-0000-0000-0000000000c1'
const INVOICE = '00000000-0000-0000-0000-0000000000f1'

Deno.test('a draft renders with the database prices and the variant template', async () => {
  const db = fakeDb(
    {
      invoice_templates: {
        template:
          '<title>{{invoice_number}}</title>{{#lines}}[{{description}}|{{amount}}]{{/lines}}{{total_due}} {{company_name}} {{client_full_name}}',
      },
      company_billing_details: {
        invoice_email: 'b@t.test',
        address_line_1: '1 Main',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P',
        country_code: 'CA',
      },
      companies: { name: 'The Tidy Team' },
      clients: { name: 'Ellen Park' },
    },
    {
      gst_percent: 5,
      subtotal: 200,
      gst_amount: 10,
      total: 210,
      lines: [{ position: 1, description: 'Clean', quantity: 2, unit_price: 100, amount: 200 }],
    },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: CLIENT,
        bill_to_company_id: null,
        variant: 'classic',
        invoice_date: '2026-12-01',
        due_date: null,
        notes: null,
        lines: [{ description: 'Clean', quantity: 2, unit_price: 100 }],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals(
    (await res.json()).html,
    '<title>Invoice #</title>[Clean|$200.00]$210.00 The Tidy Team Ellen Park',
  )
})

Deno.test('a saved invoice renders from its stored template, lines and totals', async () => {
  const db = fakeDb({
    invoices: {
      id: INVOICE,
      invoice_number: 'TT-20261201-01',
      invoice_date: '2026-12-01',
      due_date: null,
      notes: 'Thanks',
      invoice_status_id: '20000000-0000-0000-0000-000000000003',
      paid_on: '2026-12-05',
      payment_method: 'Cash',
      payment_reference: null,
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      bill_to_company_id: null,
      gst_percent: 5,
      subtotal: 200,
      gst_amount: 10,
      total: 210,
      invoice_lines: [
        { position: 2, description: 'B', quantity: 1, unit_price: 50 },
        { position: 1, description: 'A', quantity: 2, unit_price: 75 },
      ],
      invoice_templates: {
        template:
          '{{invoice_number}}:{{#lines}}[{{description}}|{{amount}}]{{/lines}}{{#paid}}P{{paid_on}}{{/paid}}{{#notes}}N{{notes}}{{/notes}}',
      },
    },
    company_billing_details: {
      invoice_email: null,
      address_line_1: null,
      address_line_2: null,
      city: null,
      province_state: null,
      postal_code: null,
      country_code: null,
    },
    companies: { name: 'The Tidy Team' },
    clients: { name: 'Ellen Park' },
  })
  const res = await handler(post({ invoice_id: INVOICE }), db)
  assertEquals(res.status, 200)
  assertEquals(
    (await res.json()).html,
    'TT-20261201-01:[A|$150.00][B|$50.00]PDecember 5, 2026NThanks',
  )
})

Deno.test('an invoice that is not found gives 404', async () => {
  const res = await handler(post({ invoice_id: INVOICE }), fakeDb({}))
  assertEquals(res.status, 404)
})

Deno.test('a draft with no template for the variant gives 404', async () => {
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: CLIENT,
        variant: 'nope',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    fakeDb({}, { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] }),
  )
  assertEquals(res.status, 404)
})
```

In `supabase/config.jsonc`, find:

```
    "exchange-rate": {
      "enabled": true,
      "verify_jwt": true
    }
  },
```

replace with:

```
    "exchange-rate": {
      "enabled": true,
      "verify_jwt": true
    },
    "render-invoice": {
      "enabled": true,
      "verify_jwt": true
    }
  },
```

Append to the end of `supabase/functions/.env.example`:

```
# Where the browser reaches Storage, for the logo and font links in a rendered invoice (render-invoice).
# Locally the function runs in a container where SUPABASE_URL is not the address the browser uses.
# ASSETS_PUBLIC_URL=http://127.0.0.1:54321
```

Append the same line, uncommented, to your own git-ignored `supabase/functions/.env`:

```bash
printf 'ASSETS_PUBLIC_URL=http://127.0.0.1:54321\n' >> supabase/functions/.env
```

In `package.json`, find (line 21):

```
    "test:fn": "deno test --allow-env --allow-net supabase/functions/ || (echo 'No Deno tests found' && exit 0)",
```

replace with:

```
    "test:fn": "deno test --allow-env --allow-net --node-modules-dir=none supabase/functions/ || (echo 'No Deno tests found' && exit 0)",
```

(Reason: with a `package.json` at the repo root Deno resolves `npm:` imports from `node_modules`, where `mustache` is not installed, and the test stops with "Could not find a matching package". `--node-modules-dir=none` makes Deno fetch npm packages itself, as the edge runtime does.)

**Gate:**

```bash
deno test --allow-env --allow-net --node-modules-dir=none supabase/functions/render-invoice/ && pnpm exec prettier --check supabase/functions/render-invoice supabase/config.jsonc package.json
```

**Expect:** `ok | 21 passed | 0 failed`, then `All matched files use Prettier code style!`. (The first run downloads `mustache` and `@supabase/supabase-js` from npm.) `.env.example` is not a Prettier file type; if Prettier complains it cannot infer a parser for it, drop it from the command.

### Step 8. First run against the real stack

```bash
supabase functions serve --env-file supabase/functions/.env > "${TMPDIR:-/tmp}/render-invoice-serve.log" 2>&1 &
sleep 8
ANON=$(supabase status -o env | grep '^ANON_KEY=' | cut -d'"' -f2)
TOKEN=$(curl -s "http://127.0.0.1:54321/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"email":"admin@example.com","password":"admin-password-123"}' | python3 -c 'import sys,json; print(json.load(sys.stdin)["access_token"])')
curl -s "http://127.0.0.1:54321/functions/v1/render-invoice" -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"invoice_id":"f1000000-0000-0000-0000-000000000003"}' | python3 -c 'import sys,json; h=json.load(sys.stdin)["html"]; print("TT-20261101-01" in h, "{{" in h)'
curl -s "http://127.0.0.1:54321/functions/v1/render-invoice" -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"draft":{"issued_by_company_id":"b0000000-0000-0000-0000-000000000001","client_id":"d0000000-0000-0000-0000-000000000001","bill_to_company_id":null,"variant":"classic","invoice_date":"2026-12-01","due_date":null,"notes":null,"lines":[{"description":"Clean","quantity":2,"unit_price":100}]}}' | python3 -c 'import sys,json; h=json.load(sys.stdin)["html"]; print("Invoice #" in h, "$220.00" in h)'
kill %1
```

**Expect:** the first `curl` prints `True False` (the invoice number is in the page and no placeholder is left); the second prints `True True` (a draft shows "Invoice #" and a total of $220.00, which is 200 plus 10% GST). If a request returns an error JSON instead, stop and report it with `$TMPDIR/render-invoice-serve.log`.

### Step 9. Commit the function (phase 3)

```bash
git add supabase/functions/render-invoice supabase/functions/.env.example supabase/config.jsonc package.json
git commit
```

### Step 10. Types

`pnpm db:reset` already regenerated the file. Check and commit it:

```bash
git diff --stat src/types/database.types.ts
pnpm typecheck
git add src/types/database.types.ts
git commit
```

**Expect:** the diff shows new `invoice_lines` types and new `invoices` columns; `pnpm typecheck` passes. If `typecheck` fails, stop and report.

### Step 11. Documentation

Replace the whole of `docs/architecture/0018-Invoice-Templates.md` with:

````md
# 0018 Invoice templates

- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`
- Date: 2026-12-04, updated 2026-12-09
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
- **A template has a style, its `variant`** (`classic`, `modern`, `two-tone`, `bold-header`; any non-blank text is allowed, default `classic`). A company has one row per version of each variant (`version`, unique with `company_id` and `variant`), and a row is a `draft` (default true) until it is approved. The code that picks a template for an invoice uses the highest `version` with `draft = false` of the variant the user chose; an invoice keeps the row it used. `locked` (default false) is set by `issue_invoice` once an invoice is sent with the row, so it is final. Assets are shared by all variants and versions of a company: one asset folder per company.
- **Lock rules, enforced by the database for every role:** a draft cannot be locked (check constraint `invoice_templates_locked_not_draft`), and a locked row cannot be updated, unlocked or deleted (trigger `invoice_templates_block_locked`, SQLSTATE `23001`). To change a locked template, add a new version.
- **The current template** of a company and variant is its latest non-draft version, locked or not: the row with the highest `version` where `draft = false`. New invoices use it. A draft is never used for an invoice. As a query: `select * from invoice_templates where company_id = $1 and variant = $2 and not draft order by version desc limit 1`. The styles a company offers are its variants that have such a row.
- The invoice email and the GST rate are not part of the template: they are the columns `invoice_email` and `gst_percent` of `company_billing_details` ([0020](0020-Company-Billing-Details.md)).

## Placeholders

The template is [Mustache](https://mustache.github.io/mustache.5.html) text, filled by the edge function `render-invoice` ([0022](0022-Invoices.md)) with the `mustache` package. `{{name}}` is replaced by an HTML-escaped value. `{{{name}}}` and `{{&name}}` print a value unescaped and are **not allowed**: the function refuses a template that has one. Money values are passed already formatted (for example `$239.00`, in CAD) and dates already written out (for example `December 1, 2026`). The Tidy Team templates in `supabase/seeds/invoice_templates/` are the reference.

| Placeholder                                                          | Meaning                                                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `{{company_name}}`                                                   | the issuing company's name (`companies.name`)                                                          |
| `{{company_address}}`                                                | its billing address on one line (`company_billing_details`)                                            |
| `{{invoice_number}}`                                                 | for example `TT-20261201-01`: company prefix, date, then an incrementing number                        |
| `{{date_today}}`                                                     | the invoice date                                                                                       |
| `{{due_date}}`                                                       | the due date, empty when there is none                                                                 |
| `{{client_full_name}}`                                               | who is billed: the client's name or the company's name                                                 |
| `{{bill_to_address}}`                                                | the billed company's address on one line; empty for a client                                           |
| `{{subtotal}}`, `{{gst_percent}}`, `{{gst_amount}}`, `{{total_due}}` | the amounts the database computed (`price_invoice_lines`); `gst_percent` is for example `5`            |
| `{{invoice_email}}`                                                  | `company_billing_details.invoice_email`, where payment is sent                                         |
| `{{assets_url}}`                                                     | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                      |
| `{{#lines}} … {{/lines}}`                                            | repeats for each invoice line, with `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}`  |
| `{{#notes}} … {{/notes}}`                                            | shown only when the invoice has notes; `{{notes}}` is the text                                         |
| `{{#paid}} … {{/paid}}`                                              | shown only when the invoice is paid, with `{{paid_on}}`, `{{payment_method}}`, `{{payment_reference}}` |
| `{{#voided}} … {{/voided}}`                                          | shown only when the invoice is void                                                                    |

Older pages (the other companies' seeded templates) also use `{{line_items}}` (the lines as multi-line text, one `description: amount` per line), `{{property_address}}` and `{{service_date}}`. The function still fills `line_items`; the other two are empty, because an invoice is no longer tied to one cleaning job.

## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. The code that renders an invoice must check.

## Consequences

- The HTML is trusted Admin input. Whatever renders it (the preview iframe, the print) must sandbox it: the app shows it in an `iframe` with `sandbox="allow-modals"` and no `allow-scripts`.
- There is no editor or upload screen yet; Admins change `template` with SQL or the dashboard and load assets with the dashboard or Storage API.
- Editing `template` changes how every invoice that uses it renders. Locking (when an invoice is sent) stops that for sent invoices; add a new version instead.
- The local Tidy Team pages are `supabase/seeds/invoice_templates/*.html`; the seed (`21_invoice_templates.sql`) copies them into the rows.
````

Create `docs/architecture/0022-Invoices.md`:

```md
# 0022 Invoices

- Ticket: T3C-B73
- Plan: `.claude/plans/T3C-B73-Invoices-Backend.md`
- Date: 2026-12-09
- Status: accepted

## Decision

An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). It is no longer tied to a cleaning job (`cleaning_job_id` is optional). What it charges for is its **lines** in `invoice_lines` (description, quantity, unit price). Its totals (`subtotal`, `gst_percent`, `gst_amount`, `total`) are computed **in the database** by `price_invoice_lines` from the lines and the issuing company's GST rate ([0020](0020-Company-Billing-Details.md)), and stored on the invoice when it is saved, so a later change of rate does not change an issued invoice. The browser never sends a total.

All changes go through functions (security invoker, so `has_permission` and RLS still decide):

| Function                                                             | What it does                                                                                                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `save_invoice(...)`                                                  | Creates a draft (number `PREFIX-YYYYMMDD-NN`) or replaces a draft's fields and lines; compare-and-set on `updated_at` |
| `issue_invoice(id)`                                                  | Draft to Sent; locks the template row used ([0018](0018-Invoice-Templates.md))                                        |
| `void_invoice(id, expected_status, reason)`                          | Draft or Sent to Void, with an optional reason                                                                        |
| `mark_invoice_paid(id, expected_status, paid_on, method, reference)` | Sent to Paid                                                                                                          |
| `unmark_invoice_paid(id, expected_status)`                           | Paid back to Sent, clearing the payment details                                                                       |
| `get_invoices(...)`                                                  | One page of the list: search, status filter, sort, page; voided invoices hidden unless asked                          |
| `price_invoice_lines(lines, company)`                                | The one place that prices lines; also used by the preview                                                             |

Status moves (trigger `invoices_check_status_move`): Draft to Sent, Draft to Void, Sent to Paid, Sent to Void, Paid to Sent. Void is final. A Paid invoice cannot be voided: unmark it first. Only a Draft can be edited (`invoices_block_sent_edits`); the status, payment details, void reason and `updated_at` can change on any invoice. **An invoice is never deleted**, by any role (`invoices_block_deletes`); void it instead. Payment is columns on the invoice (`paid_on`, `payment_method`, `payment_reference`), not a table: there are no partial payments. The check constraint `invoices_paid_matches_status` ties the Paid status to `paid_on`.

Error codes follow [0019](0019-Compare-And-Set-Updates.md): `42501` no permission, `40001` the invoice changed (or is gone, or is not a draft), `22023` invalid input (no lines, no GST rate, a bad paid date, a wrong status for the action).

A template's style is `invoice_templates.variant` ([0018](0018-Invoice-Templates.md)). The edge function `render-invoice` fills a template for the live preview (`{ draft }`, priced by `price_invoice_lines`) and for a saved invoice (`{ invoice_id }`, as issued) and returns `{ html }`. The browser shows the HTML in a sandboxed iframe and prints it ("Save as PDF"); no PDF is made on a server.

## Why

- A client or a subcontractor company can be billed, and a job is not needed.
- Totals computed once, in one function, mean the preview and the saved invoice cannot disagree, and a client cannot change an amount.
- Void instead of delete keeps the numbering and the record.
- Mustache sections give templates a real line table without a parser of our own.

## Consequences

- The local database needs `ASSETS_PUBLIC_URL` in `supabase/functions/.env` for the logo and font links in a rendered page.
- `invoices.data` (the old JSON answers) is no longer used by new code.
- Invoice numbers are unique across companies; companies whose names give the same initials share a counter for a day.
- A template used by a sent invoice is locked; to change a look, add a new version of that variant.
```

In `AGENTS.md`, make these three edits.

Find:

```
                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details
```

replace with:

```
                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details,
                               23_invoices
```

Find the line that starts `  functions/exchange-rate/     edge function + Deno tests;` and add this line directly after it:

```
  functions/render-invoice/    edge function + Deno tests; fills an invoice template (Mustache) for the preview and the print (0022)
```

Find the line that starts `- Invoices: [0018 Invoice templates]` and replace the whole line with:

```
- Invoices: [0018 Invoice templates](docs/architecture/0018-Invoice-Templates.md), [0020 Company billing details](docs/architecture/0020-Company-Billing-Details.md), [0022 Invoices](docs/architecture/0022-Invoices.md).
```

**Gate:**

```bash
pnpm exec prettier --check docs/architecture/0018-Invoice-Templates.md docs/architecture/0022-Invoices.md AGENTS.md
```

**Expect:** `All matched files use Prettier code style!`. If it lists a file, run `pnpm exec prettier --write <that file>` and show the diff in your report.

### Step 12. Commit the docs (phase 4) and run the full gate

```bash
git add docs/architecture/0018-Invoice-Templates.md docs/architecture/0022-Invoices.md AGENTS.md
git commit
pnpm test:all
```

**Expect:** the commit is created; `pnpm test:all` passes (lint, typecheck, vitest, pgTAP, Deno, Playwright). If a Playwright test fails, check whether it also fails on `main` before reporting.

## Rollback

Everything is local and in git. To undo before merging: `git switch main && git branch -D feat/T3C-B73-Invoices-Backend && pnpm db:reset`. After a merge, a hosted database needs a new migration that reverses `0078`; `0078` is **not** safely reversible by dropping columns once invoices exist, because `invoice_lines` and the payment columns would lose data. Take a dump first on any hosted project: `supabase db dump --linked -f invoices-before-0078.sql`.

## Conventional commits

Branch `feat/T3C-B73-Invoices-Backend`; PR title `feat(db): invoices billed to clients or companies, with lines and totals`.

1. `feat(db): bill invoices to a client or company with lines and totals`
   Files: `supabase/migrations/0078_invoices_billing.sql`, `supabase/seeds/21_invoice_templates.sql`, `supabase/tests/database/invoices.test.sql`. The test replaces the old one because the old one cannot pass on the new schema, so they cannot be split without a red commit.
   Body: why (job-bound table, no lines or totals, deletable drafts). Footer `Refs: T3C-B73`.
2. `feat(db): seed demo invoices, one per status`
   Files: `supabase/seeds/23_invoices.sql`, `supabase/config.jsonc` (seed path), `supabase/tests/database/invoices_seed.test.sql`. Footer `Refs: T3C-B73`.
3. `feat(functions): add render-invoice to fill an invoice template`
   Files: `supabase/functions/render-invoice/` (five files), `supabase/config.jsonc` (functions block), `supabase/functions/.env.example`, `package.json` (the `test:fn` flag). Footer `Refs: T3C-B73`.
4. `chore(web): regenerate database types for invoices`
   Files: `src/types/database.types.ts`. Footer `Refs: T3C-B73`.
5. `docs(agents): record the invoices decision and the render function`
   Files: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0022-Invoices.md`, `AGENTS.md`. Footer `Refs: T3C-B73`.

Each ends with the `Co-Authored-By` line the session gives.
