# T3C-F81 Invoices list: Bill From, Billed To and Cleaning Jobs columns

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code in this plan has not been run yet; the gates are its first run.

## User story

As operations, I should see at a glance the following new columns on the Invoices list:

- Cleaning Jobs (with a hyperlink to each job's view page)
- Bill From and Billed To

## Acceptance criteria (QA)

**Columns**

1. The Invoices list (`/invoices`) has these columns, in this order: ID, Date, **Bill From**, **Billed To**, Client Type, **Cleaning Jobs**, Total, Status, Actions.
2. **Bill From** shows the issuing company as a pill in that company's colour (for example "The Tidy Team" in red).
3. **Billed To** replaces the old "Client" header. A company-billed invoice shows the company as a pill in its colour (for example "Total Home Care" in cyan); a client-billed invoice shows the client's name as plain text.
4. **Cleaning Jobs** lists the jobs the invoice covers, oldest first, one per line, each a link to `/cleaning-jobs/show/<id>`. The link text is the job's day in the user's preferred time zone (for example `Nov 6, 2026`); on a company-billed invoice it also names the job's client (`Nov 6, 2026 — Parker Thornbury`). At most 3 jobs are shown; when there are more, a `+N more` link opens the invoice's view page. An invoice with no jobs shows `-`.

**Sort, filter, search (all in the URL)**

5. Clicking the **Bill From** header sorts by the issuing company's name: `?sort=issuer&dir=asc|desc`.
6. Clicking the **Billed To** header still sorts by the bill-to name, and the URL still says `sort=client` (old links keep working).
7. A **Bill From** filter (multi-select of companies, searchable, placeholder "Any issuer") sits after the Status filter and limits the list to invoices issued by the picked companies: `?issuer=<id>,<id>`. "Clear filters" also clears it, and a Bill From filter that matches nothing shows "No invoices match these filters".
8. The search box (placeholder "Search by number, bill-to or job client") also matches the client name of any cleaning job the invoice covers. Each word typed must match the invoice number, the bill-to name or one of those client names.
9. Every role that can see the list (User, Admin, Super Admin) sees the new columns, sort, filter and search. Status filter, "Show voided" and paging behave as before.

**Local data**

10. After `pnpm db:reset`, invoice `TT-20261115-01` (Sent, billed to Total Home Care) covers four Done jobs of Parker Thornbury, so the column has data, and searching `thornbury` finds that invoice.

## Why

The list shows the bill-to name and its kind, but not who issued the invoice (The Tidy Team or a subcontractor company) nor which cleaning jobs it covers, so operations has to open each invoice to find out. `get_invoices` (0078) already joins the issuing and billed companies; it returns their names but not their colours, cannot sort or filter by issuer, and reads nothing from `invoice_cleaning_jobs` (0079). One migration adds the issuer filter and sort, the job client search, and three values per row; the list renders them.

## Facts (verified 2026-12-17)

1. Branch `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-Invoices`, HEAD `eea648e`. The latest migration is `supabase/migrations/0080_invoices_ui_helpers.sql`.
2. `supabase/migrations/0078_invoices_billing.sql:578-677` creates `public.get_invoices(p_search text, p_status_ids uuid[], p_include_void boolean, p_sort_by text, p_sort_dir text, p_page integer, p_page_size integer)` returning `id, invoice_number, invoice_date, due_date, bill_to_name, bill_to_kind, issued_by_name, total, status_id, status_name, paid_on, updated_at, total_count`. Sort keys are `date, number, client, total, status` (line 618). Search (lines 641-646): each word must match the number or the bill-to name. It joins `public.companies ic` (issuer) and `left join public.companies bc` (billed company). Lines 701-702 revoke it from `public, anon` and grant it to `authenticated`. No later migration changes it.
3. `supabase/tests/database/invoices.test.sql` calls `get_invoices` only with positional arguments, at most 7 (lines 258-283, 420-430, 508). Its searches `'other'` and `'test client'` (lines 268, 278) must keep returning nothing and one row; its fixtures link no cleaning job to an invoice.
4. `public.companies.color_motif` is `text not null default 'default'` (`0029_color_motifs.sql:29`). `public.clients.name` and `public.cleaning_jobs.schedule` are `not null`. `invoice_number_prefix` (0078:281-294) takes the initials of the company name, so `Test Co` gives `TC` and `Test Co 2` gives `TC2`.
5. `public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)` exists (`0079_invoice_cleaning_jobs.sql:39-43`; primary key on both columns, so a job may be on two invoices); every role may read it (`:100-103`). Links can only be inserted while the invoice is a Draft (trigger, `:48-75`).
6. `save_invoice` takes 13 arguments `(uuid, timestamptz, uuid, uuid, uuid, uuid, date, date, text, jsonb, text, uuid[], uuid[])`; the 12th is `p_cleaning_job_ids` (`0079_invoice_cleaning_jobs.sql:109-123`).
7. `src/types/database.types.ts:689-693` is the generated `get_invoices` type (`pnpm db:types` regenerates it).
8. `src/features/invoices/utils/invoiceQuery.ts` defines `InvoiceSortKey` (line 2), `InvoiceQuery` (lines 5-16, `statusIds` at line 9), `INVOICE_SORT_KEYS` (lines 18-24) and `DEFAULT_INVOICE_QUERY` (lines 28-36). `utils/invoiceUrlQuery.ts:26-27` reads `status` then `void`; `:41-42` writes them. `utils/invoiceUrlQuery.test.ts:12-35` round-trips a full query and checks bad values.
9. `src/features/invoices/api/fetchInvoices.ts:12-15` defines `InvoiceListRow`; `:28-36` calls the RPC; `:39-52` maps each row. `fetchInvoices.test.ts:7-21` is the `pageRow` fixture, `:30-38` and `:53-61` the expected RPC arguments, `:44-52` a literal query, `:63-78` the expected mapped row.
10. `src/features/invoices/pages/InvoiceList.tsx`: line 1 `import { useEffect, useState } from 'react'`; line 32 `  const [query, setQuery] = useInvoiceUrlQuery()`; line 91 `hasFilters`; line 96 the Clear filters `setQuery`; lines 109-135 the search box and Status select; lines 184-197 the "Client" and "Client Type" columns. It imports nothing from `@refinedev/core`.
11. `src/features/invoices/pages/InvoiceList.test.tsx`: mocks at lines 15-27; `row()` at 29-45; `rows` at 47-61; the column test ends at line 118 with `    expect(within(second).getByText('Client')).toBeInTheDocument()`; the empty-state test is lines 144-153.
12. `src/features/clients/pages/ClientList.tsx:86-98` loads the company filter options with Refine `useList<Company>({ resource: 'companies', pagination: { mode: 'off' } })`, and `ClientList.test.tsx:42-45` mocks `@refinedev/core` `useList` with `() => ({ result: { data: companies } })`.
13. `src/shared/company/CompanyTag.tsx` renders `{ name, color_motif }` as an antd `Tag` with class `ant-tag-<motif>`. `src/shared/time-zone/usePreferredTimeZone.ts` needs Refine context, so a page test mocks it (as `InvoiceShow.test.tsx:32-34` does).
14. `src/features/invoices/pages/InvoiceShow.tsx:112-157` already lists an invoice's jobs as links, oldest first. It is not changed.
15. `supabase/seeds/23_invoices.sql`: invoice `f1000000-0000-0000-0000-000000000002` (`TT-20261115-01`) bills Total Home Care. Its step 2 (lines 31-45) inserts lines while the invoices are drafts; step 3 (line 47 on) moves them on. `supabase/seeds/13_cleaning_jobs.sql` has four Done jobs of Parker Thornbury (`e1000000-0000-0000-0000-000000000023`, a client of Total Home Care): `e3000000-0000-0000-0000-000000000025` (2026-11-06), `...0116` (2026-10-09), `...0220` (2026-09-16), `...0351` (2026-08-19). `e2e/` does not refer to Parker Thornbury or to these jobs.
16. `docs/architecture/0022-Invoices.md:21` is the `get_invoices(...)` row of the functions table. `docs/architecture/0006-Local-Seed-Data.md:34` describes `23_invoices.sql`.
17. The local database container is `supabase_db_dispatch-tracker` (`project_id` in `supabase/config.jsonc:7`).

## Decisions already made (do not reopen)

- **Branch:** the work continues on the invoices branch, renamed by creating `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices` from it (`git checkout -b`). The F81 commits go on top; there is no separate F81 PR.
- **One migration, `0081_get_invoices_columns.sql`**, drops the 7-argument `get_invoices` and creates an 8-argument one:
  - a new last argument `p_issuer_ids uuid[] default null` (empty or null means every issuer), so existing positional calls keep working;
  - a new sort key `issuer` (the issuer's name, ignoring case);
  - search: each word must match the invoice number, the bill-to name **or the client name of a linked cleaning job**;
  - three more output columns before `total_count`: `issued_by_color text`, `bill_to_color text` (`null` for a client) and `linked_jobs jsonb` (array of `{id, schedule, client_name}`, ordered by `schedule, id`, `[]` when none). The jobs are aggregated only for the rows of the page.
  - It stays `security invoker`, so RLS still decides.
- The output column is `linked_jobs`, not `cleaning_jobs`, so it cannot be confused with the table inside the PL/pgSQL body.
- **Billed To keeps the sort key `client`** (URL `sort=client`). Only its header text changes. The Client Type column stays.
- **Bill From filter:** URL param `issuer` (comma-separated UUIDs, written after `status`), `InvoiceQuery.issuerIds`, options from Refine `useList` on `companies` exactly as the Clients list does. No Billed To filter.
- Job link text: the day only (`Dec 1, 2026`, `en-US` short month, preferred time zone) for a client-billed invoice; day plus ` — <client name>` for a company-billed one. At most 3 links, then `+N more` to `/invoices/show/<id>`.
- New code stays in the invoices feature: `utils/invoiceJobLabel.ts` (the `InvoiceListJob` type and pure formatters) and `components/InvoiceJobLinks.tsx`, each with its test.
- The seed links invoice `TT-20261115-01` to the four Parker Thornbury jobs, inserted while it is still a Draft (the same idempotent pattern as its lines).
- No new architecture decision file: 0022's `get_invoices` row is updated. `AGENTS.md` does not change.
- Tests must pass without `.env.local`.

## Out of scope

- Any change to InvoiceShow, InvoiceCreate, InvoiceEdit, the form or the rendered invoice page.
- A Billed To or Client Type filter.
- Changes to `get_invoices_for_cleaning_jobs`, `get_cleaning_jobs` or the Cleaning Jobs list.
- Playwright tests (the lean suite stays as it is, 0012).
- Hosted (UAT) data: the seed is local only.

## Steps

### Phase 1: database

#### Step 0. Branch and baseline

```bash
git rev-parse --abbrev-ref HEAD
git rev-parse --short HEAD
git checkout -b feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices
ls supabase/migrations | tail -n 1
grep -c '"linked_jobs"' src/types/database.types.ts
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices
```

**Expect:** `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-Invoices`; `eea648e` (or a later commit of that branch; then re-check Facts 8-11 before editing); the new branch is created and checked out; `0080_invoices_ui_helpers.sql`; `0`; Vitest exits 0. **Otherwise stop and report.** Make sure the local stack runs (`pnpm db:start`).

#### Step 1. Migration `0081_get_invoices_columns.sql`

Create `supabase/migrations/0081_get_invoices_columns.sql` with exactly this content:

```sql
-- 0081_get_invoices_columns: the Invoices list shows who issued each invoice (Bill From), the billed
-- company as a pill (Billed To) and the cleaning jobs an invoice covers (T3C-F81).
-- get_invoices changes:
--   * new last argument p_issuer_ids: only invoices issued by these companies (null or empty: all)
--   * new sort key 'issuer': the issuing company's name
--   * search: each word must match the number, the bill-to name or a linked job's client name
--   * three output columns before total_count:
--       issued_by_color  the issuing company's color_motif
--       bill_to_color    the billed company's color_motif; null when a client is billed
--       linked_jobs      jsonb array of {id, schedule, client_name}, oldest first; [] when none
-- The other arguments, the status filter, voided handling and paging are unchanged.

drop function if exists public.get_invoices(text, uuid[], boolean, text, text, integer, integer);

create function public.get_invoices(
  p_search       text      default null,
  p_status_ids   uuid[]    default null,
  p_include_void boolean   default false,
  p_sort_by      text      default 'date',
  p_sort_dir     text      default 'desc',
  p_page         integer   default 1,
  p_page_size    integer   default 10,
  p_issuer_ids   uuid[]    default null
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
           i.total, i.invoice_status_id as status_id, s.name as status_name, i.paid_on, i.updated_at,
           ic.color_motif as issued_by_color,
           bc.color_motif as bill_to_color
    from public.invoices i
    join public.invoice_statuses s on s.id = i.invoice_status_id
    join public.companies ic on ic.id = i.issued_by_company_id
    left join public.clients c on c.id = i.client_id
    left join public.companies bc on bc.id = i.bill_to_company_id
    where (coalesce(cardinality(p_status_ids), 0) = 0 or i.invoice_status_id = any (p_status_ids))
      and (coalesce(cardinality(p_issuer_ids), 0) = 0 or i.issued_by_company_id = any (p_issuer_ids))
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
         r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

-- Only signed-in users call it; has_permission and RLS on the tables it reads still decide.
revoke execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[]) from public, anon;
grant  execute on function public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[]) to authenticated;
```

**Gate:**

```bash
pnpm db:reset
grep -c '"linked_jobs"' src/types/database.types.ts
grep -c '"p_issuer_ids"' src/types/database.types.ts
```

**Expect:** the reset finishes without an error (and regenerates the types); `1`; `1`. Leave `src/types/database.types.ts` modified: it is committed in Phase 2.

#### Step 2. pgTAP test `invoices_list_columns.test.sql`

Create `supabase/tests/database/invoices_list_columns.test.sql` with exactly this content:

```sql
-- pgTAP: the Invoices list additions to get_invoices: issuer and bill-to colours, linked jobs, the
-- issuer filter and sort, and search by a linked job's client (T3C-F81).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- Alice is a User, Carol an Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixtures, inserted as the table owner. Both companies can issue (GST rate and a template each).
insert into public.companies (id, name, color_motif) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co', 'red'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2', 'cyan');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Ellen Park');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'Test House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
-- Job 01 is the later one, so the list must order the jobs by schedule, not by id.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 3, 1, 150.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);

-- 1: anon cannot call the list.
set local role anon;
select throws_ok(
  $$select * from public.get_invoices()$$,
  '42501', null, 'anon is denied get_invoices'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 2-4: TC-20261201-01 bills Ellen Park for both jobs; TC-20261201-02 bills Test Co 2 for job 02;
-- Test Co 2 issues a third invoice to Test Co with no job.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Two cleans", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'an Admin saves a client-billed invoice with two cleaning jobs'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      null,
      'c0000000-0000-0000-0000-000000000002',
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Subcontract", "quantity": 1, "unit_price": 10}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'an Admin saves a company-billed invoice with one cleaning job'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000002',
      null,
      'c0000000-0000-0000-0000-000000000001',
      'c8000000-0000-0000-0000-000000000002',
      '2026-12-01', null, null,
      '[{"description": "Back-charge", "quantity": 1, "unit_price": 20}]'::jsonb
    )$$,
  'an Admin saves an invoice issued by the second company with no cleaning job'
);

-- 5-7: issuer and bill-to colours.
select is(
  (select issued_by_name || '/' || issued_by_color from public.get_invoices('TC-20261201-01')),
  'Test Co/red',
  'the list returns the issuer name and colour'
);
select is(
  (select bill_to_color from public.get_invoices('TC-20261201-01')),
  null,
  'a client-billed invoice has no bill-to colour'
);
select is(
  (select bill_to_name || '/' || bill_to_color from public.get_invoices('TC-20261201-02')),
  'Test Co 2/cyan',
  'a company-billed invoice returns the billed company colour'
);

-- 8-12: linked jobs, oldest first.
select is(
  (select jsonb_array_length(linked_jobs) from public.get_invoices('TC-20261201-01')),
  2,
  'the list returns both linked cleaning jobs'
);
select is(
  (select linked_jobs -> 0 ->> 'id' from public.get_invoices('TC-20261201-01')),
  'c3000000-0000-0000-0000-000000000002',
  'the linked jobs are ordered by schedule, oldest first'
);
select is(
  (select linked_jobs -> 0 ->> 'client_name' from public.get_invoices('TC-20261201-01')),
  'Ellen Park',
  'each linked job carries its client name'
);
select is(
  (select (linked_jobs -> 0 ->> 'schedule')::timestamptz from public.get_invoices('TC-20261201-01')),
  '2026-12-01 09:00:00+00'::timestamptz,
  'each linked job carries its schedule'
);
select is(
  (select linked_jobs from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000002']::uuid[])),
  '[]'::jsonb,
  'an invoice with no cleaning job returns an empty array'
);

-- 13-14: the issuer filter.
select is(
  (select count(*) from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000002']::uuid[])),
  1::bigint,
  'the issuer filter keeps only the invoices of that company'
);
select is(
  (select count(*) from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  3::bigint,
  'the issuer filter takes several companies'
);

-- 15-16: the issuer sort.
select is(
  (select issued_by_name from public.get_invoices(null, null, false, 'issuer', 'asc', 1, 1,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  'Test Co',
  'sorting by issuer ascending puts Test Co first'
);
select is(
  (select issued_by_name from public.get_invoices(null, null, false, 'issuer', 'desc', 1, 1,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  'Test Co 2',
  'sorting by issuer descending puts Test Co 2 first'
);

-- 17: search finds -02 by its job's client (its bill-to is Test Co 2, not Ellen Park).
select is(
  (select array_agg(invoice_number order by invoice_number)
     from public.get_invoices('ellen', null, false, 'number', 'asc', 1, 10,
       array['c0000000-0000-0000-0000-000000000001']::uuid[])),
  array['TC-20261201-01', 'TC-20261201-02'],
  'the search matches the bill-to name or a linked job client'
);
reset role;

-- 18: a User sees the linked jobs too.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select jsonb_array_length(linked_jobs) from public.get_invoices('TC-20261201-01')),
  2,
  'a User sees the linked cleaning jobs'
);
reset role;

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`

**Expect:** every file passes, including `invoices_list_columns.test.sql` with `ok 1` to `ok 18`, and `invoices.test.sql` still passes. **Otherwise stop and report.**

#### Step 3. Seed: link a demo invoice to cleaning jobs

In `supabase/seeds/23_invoices.sql` make these two edits.

Find:

```sql
-- every status to show. Two bill a client and one bills a subcontractor company. Needs 02_companies.sql,
-- 08_clients.sql, 20_invoice_statuses.sql, 21_invoice_templates.sql and 22_company_billing_details.sql
```

Replace with:

```sql
-- every status to show. Two bill a client and one bills a subcontractor company. Needs 02_companies.sql,
-- 08_clients.sql, 13_cleaning_jobs.sql, 20_invoice_statuses.sql, 21_invoice_templates.sql and
-- 22_company_billing_details.sql
```

Find:

```sql
-- 3. Move them on: 02 and 03 are sent, 03 is paid, 04 is sent then voided. 01 stays a draft.
```

Replace with:

```sql
-- 2b. The cleaning jobs they cover. 02 (billed to Total Home Care) covers four Done jobs of its client
-- Parker Thornbury (T3C-F81). Only a draft takes links, so a re-run adds none once it has moved on.
insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
select v.invoice_id::uuid, v.cleaning_job_id::uuid
from (values
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000025'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000116'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000220'),
  ('f1000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000351')
) as v(invoice_id, cleaning_job_id)
where exists (
  select 1 from public.invoices i
  where i.id = v.invoice_id::uuid and i.invoice_status_id = '20000000-0000-0000-0000-000000000001'  -- Draft
)
on conflict (invoice_id, cleaning_job_id) do nothing;

-- 3. Move them on: 02 and 03 are sent, 03 is paid, 04 is sent then voided. 01 stays a draft.
```

**Gate:**

```bash
pnpm db:reset
docker exec supabase_db_dispatch-tracker psql -U postgres -tA -c "select jsonb_array_length(linked_jobs) from public.get_invoices('TT-20261115-01')"
docker exec supabase_db_dispatch-tracker psql -U postgres -tA -c "select invoice_number from public.get_invoices('thornbury')"
pnpm test:db
```

**Expect:** the reset finishes without an error; `4`; `TT-20261115-01`; every pgTAP file passes. **Otherwise stop and report.**

**Commits for Phase 1:** 1 and 2 (see Conventional commits).

### Phase 2: web

#### Step 4. The list query: issuer filter and sort

In `src/features/invoices/utils/invoiceQuery.ts` make these four edits.

Find:

```ts
export type InvoiceSortKey = 'date' | 'number' | 'client' | 'total' | 'status'
```

Replace with:

```ts
export type InvoiceSortKey = 'date' | 'number' | 'client' | 'issuer' | 'total' | 'status'
```

Find:

```ts
  /** Words typed in the search box. Each word must match the invoice number or the bill-to name. */
  search: string
  /** Statuses the list is limited to. Empty means every status (Void only with `showVoid`). */
  statusIds: string[]
```

Replace with:

```ts
  /**
   * Words typed in the search box. Each word must match the invoice number, the bill-to name or
   * the client of a linked cleaning job.
   */
  search: string
  /** Statuses the list is limited to. Empty means every status (Void only with `showVoid`). */
  statusIds: string[]
  /** Issuing companies (Bill From) the list is limited to. Empty means every company. */
  issuerIds: string[]
```

Find:

```ts
  'client',
  'total',
```

Replace with:

```ts
  'client',
  'issuer',
  'total',
```

Find:

```ts
  statusIds: [],
  showVoid: false,
```

Replace with:

```ts
  statusIds: [],
  issuerIds: [],
  showVoid: false,
```

In `src/features/invoices/utils/invoiceUrlQuery.ts` make these three edits.

Find:

```ts
// default; it never throws. Params: q, status, void=1, sort, dir, page, size.
```

Replace with:

```ts
// default; it never throws. Params: q, status, issuer, void=1, sort, dir, page, size.
```

Find:

```ts
    statusIds: readList(params, 'status', isUuid),
```

Replace with:

```ts
    statusIds: readList(params, 'status', isUuid),
    issuerIds: readList(params, 'issuer', isUuid),
```

Find:

```ts
  writeList(params, 'status', query.statusIds)
```

Replace with:

```ts
  writeList(params, 'status', query.statusIds)
  writeList(params, 'issuer', query.issuerIds)
```

In `src/features/invoices/utils/invoiceUrlQuery.test.ts` make these four edits.

Find:

```ts
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'
```

Replace with:

```ts
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
```

Find:

```ts
      statusIds: [SENT_STATUS_ID, PAID_STATUS_ID],
      showVoid: true,
```

Replace with:

```ts
      statusIds: [SENT_STATUS_ID, PAID_STATUS_ID],
      issuerIds: [ISSUER],
      showVoid: true,
```

Find:

```ts
      `q=TT-2026&status=${SENT_STATUS_ID}%2C${PAID_STATUS_ID}&void=1&sort=total&dir=asc&page=3&size=25`,
```

Replace with:

```ts
      `q=TT-2026&status=${SENT_STATUS_ID}%2C${PAID_STATUS_ID}&issuer=${ISSUER}&void=1&sort=total&dir=asc&page=3&size=25`,
```

Find:

```ts
      new URLSearchParams('status=nope&void=yes&sort=owner&dir=up&page=0&size=7'),
```

Replace with:

```ts
      new URLSearchParams('status=nope&issuer=nope&void=yes&sort=owner&dir=up&page=0&size=7'),
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/utils/invoiceUrlQuery.test.ts src/features/invoices/hooks/useInvoiceUrlQuery.test.tsx`

**Expect:** all tests pass (3 and 2).

#### Step 5. Job label helpers

Create `src/features/invoices/utils/invoiceJobLabel.ts` with exactly this content:

```ts
/** One cleaning job an invoice covers, as get_invoices returns it in `linked_jobs`. */
export interface InvoiceListJob {
  id: string
  /** The job's timestamptz. */
  schedule: string
  client_name: string
}

/** The day of a job in the given IANA time zone, for example `Dec 1, 2026`. */
export function formatJobDate(schedule: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(schedule))
}

/**
 * The link text of a job in the Invoices list: its day, plus its client when asked (a
 * company-billed invoice can cover jobs of several clients).
 */
export function invoiceJobLabel(job: InvoiceListJob, timeZone: string, showClient: boolean): string {
  const day = formatJobDate(job.schedule, timeZone)
  return showClient ? `${day} — ${job.client_name}` : day
}
```

Create `src/features/invoices/utils/invoiceJobLabel.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import { formatJobDate, invoiceJobLabel } from '@/features/invoices/utils/invoiceJobLabel'

const JOB = { id: 'j1', schedule: '2026-12-01T03:00:00+00:00', client_name: 'Parker Thornbury' }

describe('formatJobDate', () => {
  it('shows the day of the job in the given time zone', () => {
    expect(formatJobDate(JOB.schedule, 'UTC')).toBe('Dec 1, 2026')
    expect(formatJobDate(JOB.schedule, 'America/Edmonton')).toBe('Nov 30, 2026')
  })
})

describe('invoiceJobLabel', () => {
  it('is the day alone, or the day and the client', () => {
    expect(invoiceJobLabel(JOB, 'UTC', false)).toBe('Dec 1, 2026')
    expect(invoiceJobLabel(JOB, 'UTC', true)).toBe('Dec 1, 2026 — Parker Thornbury')
  })
})
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/utils/invoiceJobLabel.test.ts`

**Expect:** 2 tests pass.

#### Step 6. `InvoiceJobLinks` component

Create `src/features/invoices/components/InvoiceJobLinks.tsx` with exactly this content:

```tsx
import { Flex } from 'antd'
import { Link } from 'react-router'
import { invoiceJobLabel, type InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'

/** How many job links a list cell shows before "+N more". */
const MAX_JOB_LINKS = 3

interface Props {
  invoiceId: string
  /** The jobs the invoice covers, oldest first. */
  jobs: InvoiceListJob[]
  /** Name each job's client (a company-billed invoice). */
  showClient: boolean
  timeZone: string
}

/**
 * The cleaning jobs of one invoice in the Invoices list, one link per line to the job's view page.
 * After three, a "+N more" link opens the invoice, which lists them all. No jobs shows a dash.
 */
export function InvoiceJobLinks({ invoiceId, jobs, showClient, timeZone }: Props) {
  if (jobs.length === 0) return <>-</>
  const shown = jobs.slice(0, MAX_JOB_LINKS)
  const hidden = jobs.length - shown.length
  return (
    <Flex vertical gap={2}>
      {shown.map((job) => (
        <Link key={job.id} to={`/cleaning-jobs/show/${job.id}`}>
          {invoiceJobLabel(job, timeZone, showClient)}
        </Link>
      ))}
      {hidden > 0 ? (
        <Link to={`/invoices/show/${invoiceId}`}>{`+${String(hidden)} more`}</Link>
      ) : null}
    </Flex>
  )
}
```

Create `src/features/invoices/components/InvoiceJobLinks.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { InvoiceJobLinks } from '@/features/invoices/components/InvoiceJobLinks'
import type { InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'

function job(day: number, clientName = 'Ellen Park'): InvoiceListJob {
  return {
    id: `j${String(day)}`,
    schedule: `2026-12-0${String(day)}T09:00:00+00:00`,
    client_name: clientName,
  }
}

function renderLinks(jobs: InvoiceListJob[], showClient = false) {
  return render(
    <MemoryRouter>
      <InvoiceJobLinks invoiceId="i1" jobs={jobs} showClient={showClient} timeZone="UTC" />
    </MemoryRouter>,
  )
}

describe('InvoiceJobLinks', () => {
  it('shows a dash when the invoice covers no cleaning job', () => {
    renderLinks([])
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('links each job to its view page, labelled with its day', () => {
    renderLinks([job(1), job(2)])
    expect(screen.getByRole('link', { name: 'Dec 1, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
    expect(screen.getByRole('link', { name: 'Dec 2, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j2',
    )
  })

  it('names the client when asked (a company is billed)', () => {
    renderLinks([job(1, 'Parker Thornbury')], true)
    expect(screen.getByRole('link', { name: 'Dec 1, 2026 — Parker Thornbury' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })

  it('shows three jobs and links the rest to the invoice', () => {
    renderLinks([job(1), job(2), job(3), job(4)])
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: 'Dec 4, 2026' })).toBeNull()
    expect(screen.getByRole('link', { name: '+1 more' })).toHaveAttribute(
      'href',
      '/invoices/show/i1',
    )
  })
})
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/components/InvoiceJobLinks.test.tsx`

**Expect:** 4 tests pass.

#### Step 7. `fetchInvoices`: send the issuer filter, map the new columns

In `src/features/invoices/api/fetchInvoices.ts` make these four edits.

Find:

```ts
import { throwIfError } from '@/features/invoices/utils/rpcError'
```

Replace with:

```ts
import type { InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'
import { throwIfError } from '@/features/invoices/utils/rpcError'
```

Find:

```ts
/**
 * One row of the Invoices list. The generated type says every column is always set; the due and
 * paid dates are optional, so they can be null.
 */
export type InvoiceListRow = Omit<InvoicePageRow, 'total_count' | 'due_date' | 'paid_on'> & {
  due_date: string | null
  paid_on: string | null
}
```

Replace with:

```ts
/**
 * One row of the Invoices list. The generated type says every column is always set; the due and
 * paid dates are optional and a client-billed invoice has no bill-to colour, so they can be null.
 * The linked jobs come back as jsonb; this is the shape get_invoices builds.
 */
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs'
> & {
  due_date: string | null
  paid_on: string | null
  /** The billed company's colour; null when a client is billed. */
  bill_to_color: string | null
  /** The cleaning jobs the invoice covers, oldest first. */
  linked_jobs: InvoiceListJob[]
}
```

Find:

```ts
    p_page_size: query.pageSize,
  })
```

Replace with:

```ts
    p_page_size: query.pageSize,
    p_issuer_ids: query.issuerIds.length > 0 ? query.issuerIds : undefined,
  })
```

Find:

```ts
    paid_on: row.paid_on,
    updated_at: row.updated_at,
  }))
```

Replace with:

```ts
    paid_on: row.paid_on,
    updated_at: row.updated_at,
    issued_by_color: row.issued_by_color,
    bill_to_color: row.bill_to_color,
    linked_jobs: row.linked_jobs as unknown as InvoiceListJob[],
  }))
```

In `src/features/invoices/api/fetchInvoices.test.ts` make these five edits.

Find:

```ts
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  total_count: 42,
}
```

Replace with:

```ts
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  issued_by_color: 'red',
  bill_to_color: 'cyan',
  linked_jobs: [
    { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
  ],
  total_count: 42,
}
```

Find:

```ts
      p_page: 1,
      p_page_size: 10,
    })
```

Replace with:

```ts
      p_page: 1,
      p_page_size: 10,
      p_issuer_ids: undefined,
    })
```

Find:

```ts
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
```

Replace with:

```ts
      statusIds: [SENT_STATUS_ID],
      issuerIds: ['co1'],
      showVoid: true,
```

Find:

```ts
      p_page: 2,
      p_page_size: 25,
    })
```

Replace with:

```ts
      p_page: 2,
      p_page_size: 25,
      p_issuer_ids: ['co1'],
    })
```

Find:

```ts
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
      },
    ])
```

Replace with:

```ts
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
        issued_by_color: 'red',
        bill_to_color: 'cyan',
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
        ],
      },
    ])
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api/fetchInvoices.test.ts`

**Expect:** 3 tests pass. (`pnpm typecheck` still fails until Step 8, because the `InvoiceList.test.tsx` fixtures miss the new fields; that is expected here.)

#### Step 8. `InvoiceList`: columns, Bill From sort and filter, search text

In `src/features/invoices/pages/InvoiceList.tsx` make these nine edits.

Find:

```tsx
import { useEffect, useState } from 'react'
import { List } from '@refinedev/antd'
```

Replace with:

```tsx
import { useEffect, useMemo, useState } from 'react'
import { List } from '@refinedev/antd'
import { useList } from '@refinedev/core'
```

Find:

```tsx
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
```

Replace with:

```tsx
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceJobLinks } from '@/features/invoices/components/InvoiceJobLinks'
```

Find:

```tsx
import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
```

Replace with:

```tsx
import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'
```

Find:

```tsx
 * invoices are hidden until "Show voided" is on, and then shown muted.
 */
export function InvoiceList() {
  const [query, setQuery] = useInvoiceUrlQuery()
```

Replace with:

```tsx
 * invoices are hidden until "Show voided" is on, and then shown muted. Bill From and a billed
 * company are pills in the company's colour; Cleaning Jobs links each job to its view page, and
 * the Bill From filter lives in the URL too (T3C-F81).
 */
export function InvoiceList() {
  const [query, setQuery] = useInvoiceUrlQuery()
  const { timeZone } = usePreferredTimeZone()
  // The companies the Bill From filter offers. Loaded once (no paging), sorted by name.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
  })
  const issuerOptions = useMemo(
    () =>
      // The list is empty until the companies have loaded.
      ((companyRows.data as Company[] | undefined) ?? [])
        .map((company) => ({ value: company.id, label: company.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [companyRows.data],
  )
```

Find:

```tsx
  const hasFilters = query.search.trim() !== '' || query.statusIds.length > 0
```

Replace with:

```tsx
  const hasFilters =
    query.search.trim() !== '' || query.statusIds.length > 0 || query.issuerIds.length > 0
```

Find:

```tsx
          setQuery({ ...query, search: '', statusIds: [], page: 1 })
```

Replace with:

```tsx
          setQuery({ ...query, search: '', statusIds: [], issuerIds: [], page: 1 })
```

Find:

```tsx
          placeholder="Search by number or bill-to name"
```

Replace with:

```tsx
          placeholder="Search by number, bill-to or job client"
```

Find:

```tsx
          onChange={(statusIds: string[]) => {
            setQuery({ ...query, statusIds, page: 1 })
          }}
        />
```

Replace with:

```tsx
          onChange={(statusIds: string[]) => {
            setQuery({ ...query, statusIds, page: 1 })
          }}
        />
        <Select
          aria-label="Bill From"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          maxTagCount="responsive"
          placeholder="Any issuer"
          style={{ minWidth: 200 }}
          options={issuerOptions}
          value={query.issuerIds}
          onChange={(issuerIds: string[]) => {
            setQuery({ ...query, issuerIds, page: 1 })
          }}
        />
```

Find:

```tsx
        <Table.Column<InvoiceListRow>
          key="client"
          title="Client"
          sorter
          sortOrder={sortOrderFor('client')}
          render={(_, record) => <BillToName name={record.bill_to_name} />}
        />
        <Table.Column<InvoiceListRow>
          key="clientType"
          title="Client Type"
          render={(_, record) => (
            <BillToKind kind={record.bill_to_kind === 'client' ? 'client' : 'company'} />
          )}
        />
```

Replace with:

```tsx
        <Table.Column<InvoiceListRow>
          key="issuer"
          title="Bill From"
          sorter
          sortOrder={sortOrderFor('issuer')}
          render={(_, record) => (
            <CompanyTag
              company={{ name: record.issued_by_name, color_motif: record.issued_by_color }}
            />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="client"
          title="Billed To"
          sorter
          sortOrder={sortOrderFor('client')}
          render={(_, record) =>
            record.bill_to_kind === 'company' ? (
              <CompanyTag
                company={{ name: record.bill_to_name, color_motif: record.bill_to_color }}
              />
            ) : (
              <BillToName name={record.bill_to_name} />
            )
          }
        />
        <Table.Column<InvoiceListRow>
          key="clientType"
          title="Client Type"
          render={(_, record) => (
            <BillToKind kind={record.bill_to_kind === 'client' ? 'client' : 'company'} />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="cleaningJobs"
          title="Cleaning Jobs"
          render={(_, record) => (
            <InvoiceJobLinks
              invoiceId={record.id}
              jobs={record.linked_jobs}
              showClient={record.bill_to_kind === 'company'}
              timeZone={timeZone}
            />
          )}
        />
```

In `src/features/invoices/pages/InvoiceList.test.tsx` make these five edits.

Find:

```tsx
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
```

Replace with:

```tsx
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: companies } }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))

// Company ids are UUIDs, as in the database: the URL only keeps UUIDs.
const CO1 = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const companies = [{ id: CO1, name: 'The Tidy Team' }]
```

Find:

```tsx
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    ...overrides,
```

Replace with:

```tsx
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    issued_by_color: 'red',
    bill_to_color: 'cyan',
    linked_jobs: [],
    ...overrides,
```

Find:

```tsx
const rows = [
  row({}),
  row({
    id: 'i2',
    invoice_number: 'TT-20261202-01',
    invoice_date: '2026-12-02',
    bill_to_name: 'Ellen Park',
    bill_to_kind: 'client',
    total: 210,
    status_id: SENT_STATUS_ID,
    status_name: 'Sent',
    paid_on: null,
  }),
```

Replace with:

```tsx
const rows = [
  row({
    linked_jobs: [
      { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Parker Thornbury' },
    ],
  }),
  row({
    id: 'i2',
    invoice_number: 'TT-20261202-01',
    invoice_date: '2026-12-02',
    bill_to_name: 'Ellen Park',
    bill_to_kind: 'client',
    bill_to_color: null,
    total: 210,
    status_id: SENT_STATUS_ID,
    status_name: 'Sent',
    paid_on: null,
    linked_jobs: [{ id: 'j2', schedule: '2026-12-01T09:00:00+00:00', client_name: 'Ellen Park' }],
  }),
```

Find:

```tsx
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })
```

Replace with:

```tsx
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })

  it('shows who bills (Bill From) and who is billed (Billed To) as company pills', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Bill From/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Billed To/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(first).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Ellen Park')).not.toHaveClass('ant-tag')
  })

  it('links each cleaning job to its page, naming the client when a company is billed', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Cleaning Jobs/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(
      within(first).getByRole('link', { name: 'Nov 6, 2026 — Parker Thornbury' }),
    ).toHaveAttribute('href', '/cleaning-jobs/show/j1')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByRole('link', { name: 'Dec 1, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j2',
    )
  })

  it('asks for the invoices of the Bill From companies in the URL', () => {
    renderAt(`/invoices?issuer=${CO1}`)
    expect(useInvoices).toHaveBeenLastCalledWith({ ...DEFAULT_INVOICE_QUERY, issuerIds: [CO1] })
    expect(screen.getByLabelText('Bill From')).toBeInTheDocument()
  })

  it('sorts by Bill From and writes it to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('columnheader', { name: /Bill From/ }))
    expect(location()).toBe('?sort=issuer&dir=asc')
  })
```

Find:

```tsx
    renderAt('/invoices?q=nobody')
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })
```

Replace with:

```tsx
    renderAt('/invoices?q=nobody')
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('treats a Bill From filter as a filter, and clears it', async () => {
    useInvoices.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt(`/invoices?issuer=${CO1}`)
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices
pnpm typecheck
```

**Expect:** every invoices test passes (including the 5 new `InvoiceList` tests); typecheck exits 0. If `getByLabelText('Bill From')` finds more than one element, **stop and report**.

#### Step 9. Format and lint the touched web files

```bash
pnpm exec prettier --write src/features/invoices/utils/invoiceQuery.ts src/features/invoices/utils/invoiceUrlQuery.ts src/features/invoices/utils/invoiceUrlQuery.test.ts src/features/invoices/utils/invoiceJobLabel.ts src/features/invoices/utils/invoiceJobLabel.test.ts src/features/invoices/components/InvoiceJobLinks.tsx src/features/invoices/components/InvoiceJobLinks.test.tsx src/features/invoices/api/fetchInvoices.ts src/features/invoices/api/fetchInvoices.test.ts src/features/invoices/pages/InvoiceList.tsx src/features/invoices/pages/InvoiceList.test.tsx
pnpm lint
```

**Expect:** prettier lists the 11 files (some "unchanged"); lint reports 0 errors (a warning that already exists on the base branch is not part of this plan). If prettier changed anything beyond whitespace and line wrapping, **stop and report**.

**Commit for Phase 2:** 3.

### Phase 3: docs

#### Step 10. Architecture and seed docs

In `docs/architecture/0022-Invoices.md`, find:

```md
One page of the list: search, status filter, sort, page; voided invoices hidden unless asked
```

Replace with:

```md
One page of the list: search (number, bill-to name or a linked job's client), status and issuer filters, sort (incl. issuer), page; voided invoices hidden unless asked. Each row also carries the issuer and billed company colours and its linked cleaning jobs, oldest first (T3C-F81)
```

In `docs/architecture/0006-Local-Seed-Data.md`, find:

```md
  10. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73).
```

Replace with:

```md
  10. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73). The Sent one, billed to Total Home Care, covers four Done jobs of Parker Thornbury (T3C-F81).
```

**Gate:**

```bash
pnpm exec prettier --write docs/architecture/0022-Invoices.md docs/architecture/0006-Local-Seed-Data.md
git diff --stat -- docs/
```

**Expect:** prettier re-aligns the functions table in 0022; the diff touches only those two files.

**Commit for Phase 3:** 4.

#### Step 11. Full gate and manual check

```bash
pnpm lint && pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm test:db && pnpm test:fn && pnpm test:e2e
```

**Expect:** all pass. **Otherwise stop and report.**

Manual check (`pnpm dev`, after `pnpm db:reset`), signed in as the seeded Admin, preferred time zone `America/Edmonton`:

1. `/invoices`: the header reads ID, Date, Bill From, Billed To, Client Type, Cleaning Jobs, Total, Status, Actions; the filters read search, Status, Bill From, Show voided.
2. `TT-20261115-01`: Bill From "The Tidy Team" (red pill), Billed To "Total Home Care" (cyan pill), Cleaning Jobs `Aug 19, 2026 — Parker Thornbury`, `Sep 16, 2026 — Parker Thornbury`, `Oct 9, 2026 — Parker Thornbury`, then `+1 more`. A job link opens that job's view page; `+1 more` opens the invoice's view page.
3. `TT-20261201-01` (Draft, Sam Newbie): Billed To is plain text "Sam Newbie", Cleaning Jobs shows `-`.
4. Search `thornbury` + Enter: only `TT-20261115-01` is left; the URL has `q=thornbury`.
5. Bill From filter: pick "Total Home Care": "No invoices match these filters" (every seed invoice is issued by The Tidy Team); pick "The Tidy Team" instead: the invoices are back; the URL has `issuer=b0000000-0000-0000-0000-000000000001`. "Clear filters" (on the empty state) clears it.
6. Click "Bill From": the URL gets `sort=issuer&dir=asc`. Click "Billed To": the URL gets `sort=client&dir=asc` and the rows sort by name.
7. Turn on "Show voided": the voided row shows `-` in Cleaning Jobs.
8. Sign in as the seeded User: the same columns, filter, sort and links work.

## Rollback

- Before the branch is pushed: `git switch feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-Invoices && git branch -D feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices`, then `pnpm db:reset` to drop the new function version locally. The old branch still points at `eea648e`.
- After merge: `git revert` the four F81 commits (newest first). The migration is already applied on UAT and a revert does not undo it. The old frontend still works against the 8-argument function (it sends 7 named arguments and `p_issuer_ids` has a default, and it ignores the extra columns), so a database rollback is optional. If one is wanted, add a new migration that recreates `get_invoices` exactly as in `0078_invoices_billing.sql:578-677` (with `drop function if exists public.get_invoices(text, uuid[], boolean, text, text, integer, integer, uuid[]);` first) and its grants.

## Conventional commits

Branch: `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices`, created with `git checkout -b` from `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-Invoices` (Step 0). No separate PR: these commits ride on the invoices PR opened from this branch; add T3C-F81 to its description and its `Refs` list.

1. `feat(db): add issuer filter, colours and jobs to get_invoices`
   - Stage: `supabase/migrations/0081_get_invoices_columns.sql`, `supabase/tests/database/invoices_list_columns.test.sql`
   - Footer: `Refs: T3C-F81`
2. `chore(db): link the Total Home Care demo invoice to its jobs`
   - Stage: `supabase/seeds/23_invoices.sql`
   - Footer: `Refs: T3C-F81`
3. `feat(web): add Bill From, Billed To and Cleaning Jobs to invoices`
   - Stage: `src/types/database.types.ts`, `src/features/invoices/utils/invoiceQuery.ts`, `src/features/invoices/utils/invoiceUrlQuery.ts`, `src/features/invoices/utils/invoiceUrlQuery.test.ts`, `src/features/invoices/utils/invoiceJobLabel.ts`, `src/features/invoices/utils/invoiceJobLabel.test.ts`, `src/features/invoices/components/InvoiceJobLinks.tsx`, `src/features/invoices/components/InvoiceJobLinks.test.tsx`, `src/features/invoices/api/fetchInvoices.ts`, `src/features/invoices/api/fetchInvoices.test.ts`, `src/features/invoices/pages/InvoiceList.tsx`, `src/features/invoices/pages/InvoiceList.test.tsx`
   - Body: code and tests are one commit, because the regenerated types and the new query field make the old test fixtures fail typecheck.
   - Footer: `Refs: T3C-F81`
4. `docs(db): describe the new get_invoices columns and seed links`
   - Stage: `docs/architecture/0022-Invoices.md`, `docs/architecture/0006-Local-Seed-Data.md`
   - Footer: `Refs: T3C-F81`
5. `docs(plans): add T3C-F81 invoices additional columns plan`
   - Stage: `.claude/plans/T3C-F81-Invoices-Additional-Columns.md`
   - Footer: `Refs: T3C-F81`

Each agent commit ends with the `Co-Authored-By` line after the footer.
