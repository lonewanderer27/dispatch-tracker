# T3C-S32 Seed a starting invoice template for each company

> **Status: PENDING REVIEW, and BLOCKED on Finance data.** Not approved for implementation until the owner removes this line and Finance has supplied the values in the "Inputs required" table.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. **Never invent a template, email address or GST rate.**

## Why

Source: sprint sheet `The Tidy Team - Digital Platforms Sprint - Sprint 2_ Nov-23-27-2026'.csv`.

- T3C-S32: "As a finance user, I want a starting invoice template for each company, so that invoices can be generated without manual setup." Acceptance: after seeding, each company in S8 has one invoice template; template text, invoice email and GST percent for each company are supplied by Finance; running the seed twice creates no duplicates.

The story was numbered S31 before the sprint sheet renumbered it. T3C-B30 now stores each template as one HTML page, with its CSS inside a `<style>` block, in the text column `invoice_templates.template`. Images and fonts the page uses (assets) are the only files in Supabase Storage. The invoice email and GST rate Finance also supplies are now columns of `companies`, so they are seeded into the companies, not the template rows.

Priority is Lowest. The story says the values come from Finance, and they are not in the sheet.

## Facts (verified 2026-12-04)

1. Needs `supabase/migrations/0054_company_invoice_details.sql` (adds `companies.invoice_email` and `companies.gst_percent`) and `supabase/migrations/0055_invoice_templates.sql` (both T3C-B30, `.claude/plans/T3C-B30-Invoice-Templates-Table.md`), the `20_invoice_statuses.sql` seed entry in `supabase/config.jsonc` (T3C-B28-S29, `.claude/plans/T3C-B28-S29-Invoice-Statuses-Table.md`) and `supabase/seeds/02_companies.sql`. If any is missing, **stop and report**.
2. `invoice_templates` has the columns `id`, `company_id`, `template`, `draft` (default true) and `version` (default 1), with `unique (company_id, version)`, so `on conflict (company_id, version) do nothing` makes the seed idempotent. `template` is required text and must not be blank. The invoice email and GST rate are columns of `companies` (nullable, added by `0054_company_invoice_details.sql`), so they are seeded in `supabase/seeds/02_companies.sql`, the seed of that table, whose insert ends `on conflict (name) do update set color_motif = excluded.color_motif`.
3. Seeds are one file per table, numbered in load order, and listed in `seed.sql_paths` in `supabase/config.jsonc`. `20_invoice_statuses.sql` is the last entry once the invoice tables plan is done, so this seed is `supabase/seeds/21_invoice_templates.sql`, registered after it. Seeds run only on `pnpm db:reset`, as SQL: a seed cannot read a file, so each HTML page is pasted into the seed inside a dollar-quoted string. `AGENTS.md` (Layout, `seeds/` line) and `docs/architecture/0006-Local-Seed-Data.md` list every seed file and must gain `21_invoice_templates`.
4. The Tidy Team page already exists as `supabase/seeds/invoice_templates/tidy-team.html` (one page, CSS inside `<style>`, no assets), built from the sample invoice. Its placeholders (`{{company_name}}`, `{{line_items}}` and so on) are listed in `docs/architecture/0018-Invoice-Templates.md` once T3C-B30 lands. Each page in that folder is the source of one seed row; the seed SQL holds a verbatim copy and Step 3 checks they match.
5. Assets (images, fonts) live in the public bucket `invoice-assets` (created by `0055_invoice_templates.sql`, which also sets its file types and policies), in a folder named by the company's uuid, for example `<company_id>/logo.png`. A page refers to an asset as `{{assets_url}}/logo.png`. Buckets are filled locally from a folder named in `supabase/config.jsonc` (`storage.buckets.<name>.objects_path`), which the CLI uploads with `supabase seed buckets`. Company ids are random unless the seed sets them, so Step 1c gives the four local companies fixed ids (`b0000000-0000-0000-0000-00000000000{1..4}`); those ids name the asset folders.
6. The four company names are exactly: `The Tidy Team`, `Total Home Care`, `Maids in Pink`, `Diamond MIP`.

## Inputs required (from Finance)

| Company         | Company id (fixed)                     | HTML page                                                  | Assets (images, fonts) | Invoice email    | GST percent (0 to 100) |
| --------------- | -------------------------------------- | ---------------------------------------------------------- | ---------------------- | ---------------- | ---------------------- |
| The Tidy Team   | `b0000000-0000-0000-0000-000000000001` | already in repo (`seeds/invoice_templates/tidy-team.html`) | none                   | `<<EMAIL_TIDY>>` | `<<GST_TIDY>>`         |
| Total Home Care | `b0000000-0000-0000-0000-000000000002` | `<<HTML_THC>>`                                             | `<<ASSETS_THC>>`       | `<<EMAIL_THC>>`  | `<<GST_THC>>`          |
| Maids in Pink   | `b0000000-0000-0000-0000-000000000003` | `<<HTML_MIP>>`                                             | `<<ASSETS_MIP>>`       | `<<EMAIL_MIP>>`  | `<<GST_MIP>>`          |
| Diamond MIP     | `b0000000-0000-0000-0000-000000000004` | `<<HTML_DMIP>>`                                            | `<<ASSETS_DMIP>>`      | `<<EMAIL_DMIP>>` | `<<GST_DMIP>>`         |

Finance supplies, per company, one HTML page, any assets the page uses (PNG, JPEG, WebP, GIF, WOFF or WOFF2, each 5 MiB or less; no SVG), the invoice email and the GST percent. The page must be one file with its CSS in a `<style>` block (no `<link rel="stylesheet">`), must refer to assets as `{{assets_url}}/<file name>`, and must not contain the text `$html$`. The implementer copies each supplied page to `supabase/seeds/invoice_templates/<slug>.html` (`total-home-care`, `maids-in-pink`, `diamond-mip`), replaces the `<<EMAIL_...>>` and `<<GST_...>>` tokens in `supabase/seeds/02_companies.sql` (Step 1c; email inside single quotes, a single quote doubled; GST a bare number like `10` or `5.5`), and never edits a page. **If any value or file is missing, or a page breaks the rules above, stop and report.**

## Decisions already made (do not reopen)

- The seed joins `companies` by name, so it inserts nothing for a company that does not exist.
- The invoice email and GST rate are seeded into `companies` by editing `02_companies.sql` (its existing rows gain the two columns, and its `on conflict` update sets them), not into `invoice_templates`.
- `invoice_templates.template` is the page itself, pasted verbatim into the seed between `$html$` tags. The page files stay in `supabase/seeds/invoice_templates/` as the editable source, and a gate checks that the seed holds each one unchanged.
- Finance's pages are used as supplied; the implementer does not edit, rewrite or sanitise the HTML.
- Assets are optional per company. The assets step (Step 4) is done only if an Assets cell is not `none`; the Tidy Team has none.
- A new file `21_invoice_templates.sql` is added and registered; no migration, no UI.
- Each seeded template is version 1 and approved (`draft = false`), so invoices can use it straight away.
- The test asserts four templates (one per seeded company), each a full HTML page.

### Open questions (do not block)

1. Finance has not supplied the pages, assets, invoice email or GST percent for the other three companies, nor the Tidy Team's email and GST. Who owns getting them, and by when?
2. The seed is local only; SIT and production will need the pages and assets loaded another way.
3. Whether `supabase db reset` uploads the bucket files itself or only `supabase seed buckets` does depends on the CLI version. Step 4 runs `seed buckets` explicitly so it works either way.
4. The pages (and any assets) are committed to the repo. Confirm Finance is happy for the branding to be in git.
5. A page and its seed copy can drift apart when someone edits one. Step 3's check catches it only when the seed is run through this plan; the Edit step (a later story) will change the row directly.

## Out of scope

- Inventing placeholder data, templates or assets. The table, its constraints and RLS (T3C-B30). UI. The Edit, Assign and Preview screens.

## Steps

### Step 0. Branch, baseline and inputs

```bash
git status --short && git switch -c feat/T3C-S32-Invoice-Templates-Seed && pnpm db:start && ls supabase/migrations/0054_company_invoice_details.sql supabase/migrations/0055_invoice_templates.sql supabase/seeds/invoice_templates/tidy-team.html
```

**Gate:** `git branch --show-current`
**Expect:** `feat/T3C-S32-Invoice-Templates-Seed`, and the `ls` finds all three files. Otherwise stop and report. Also stop if any Inputs table cell is still a `<<...>>` token.

### Step 1. Page files

Copy each page Finance supplied to `supabase/seeds/invoice_templates/<slug>.html`: `total-home-care.html`, `maids-in-pink.html`, `diamond-mip.html`. `tidy-team.html` is already there (if it is still untracked, include it in commit 1). Do not change any page.

**Gate:** `ls supabase/seeds/invoice_templates && grep -lE '<link[^>]+stylesheet|\$html\$' supabase/seeds/invoice_templates/*.html | wc -l`
**Expect:** the four file names (`diamond-mip.html`, `maids-in-pink.html`, `tidy-team.html`, `total-home-care.html`), then `0`. Anything else: stop and report.

### Step 1a. Seed (create file)

Create `supabase/seeds/21_invoice_templates.sql` with the content below. Replace each `<<HTML_...>>` token with the whole content of that company's file in `supabase/seeds/invoice_templates/` (`<<HTML_TIDY>>` is `tidy-team.html`, `<<HTML_THC>>` is `total-home-care.html`, `<<HTML_MIP>>` is `maids-in-pink.html`, `<<HTML_DMIP>>` is `diamond-mip.html`), pasted exactly as it is, including its final newline, directly between the two `$html$` tags.

```sql
-- Local development seed: invoice templates. NEVER run against a hosted project.

-- Reference data: one starting invoice template per company. `template` is the whole HTML page, with its
-- CSS inside a <style> block. The pages are also kept as files in supabase/seeds/invoice_templates/.
-- Safe to run more than once.
insert into public.invoice_templates (company_id, template, draft, version)
select c.id, v.template, false, 1
from (values
  ('The Tidy Team', $html$<<HTML_TIDY>>$html$),
  ('Total Home Care', $html$<<HTML_THC>>$html$),
  ('Maids in Pink', $html$<<HTML_MIP>>$html$),
  ('Diamond MIP', $html$<<HTML_DMIP>>$html$)
) as v (company_name, template)
join public.companies c on c.name = v.company_name
on conflict (company_id, version) do nothing;
```

### Step 1b. Register the seed (edit `supabase/config.jsonc`) and docs

In `supabase/config.jsonc`, find (exactly once) `        "./seeds/20_invoice_statuses.sql"` and replace with:

```
        "./seeds/20_invoice_statuses.sql",
        "./seeds/21_invoice_templates.sql"
```

In `AGENTS.md`, find (exactly once) `19_preferred_cleaners, 20_invoice_statuses` and replace with `19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates`. In `docs/architecture/0006-Local-Seed-Data.md`, find the line ``  7. `20_invoice_statuses.sql`: the invoice statuses Draft, Sent and Paid, with fixed ids.`` and append a new line after it: ``  8. `21_invoice_templates.sql`: one starting invoice template per company, from the pages in `supabase/seeds/invoice_templates/`.``

### Step 1c. Company invoice email and GST rate (edit `supabase/seeds/02_companies.sql`)

Find (exactly once):

```
-- Safe to run more than once: a re-run resets the colours to these values.
insert into public.companies (name, color_motif) values
  ('The Tidy Team', 'red'),
  ('Total Home Care', 'cyan'),
  ('Maids in Pink', 'magenta'),
  ('Diamond MIP', 'blue')
on conflict (name) do update set color_motif = excluded.color_motif;
```

Replace with the block below, with every `<<...>>` token replaced from the Inputs table:

```
-- Safe to run more than once: a re-run resets the colours, invoice emails and GST rates to these values.
-- Fixed ids: each company's invoice template assets in Storage are in a folder named by its id.
insert into public.companies (id, name, color_motif, invoice_email, gst_percent) values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', '<<EMAIL_TIDY>>', <<GST_TIDY>>),
  ('b0000000-0000-0000-0000-000000000002', 'Total Home Care', 'cyan', '<<EMAIL_THC>>', <<GST_THC>>),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', '<<EMAIL_MIP>>', <<GST_MIP>>),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', '<<EMAIL_DMIP>>', <<GST_DMIP>>)
on conflict (name) do update
  set color_motif = excluded.color_motif,
      invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent;
```

**Gate:** `grep -c "<<" supabase/seeds/02_companies.sql supabase/seeds/21_invoice_templates.sql`
**Expect:** `supabase/seeds/02_companies.sql:0` and `supabase/seeds/21_invoice_templates.sql:0`. (If a page itself contains `<<`, stop and report.)

### Step 2. pgTAP test (create file)

Create `supabase/tests/database/invoice_templates_seed.test.sql` with exactly this content:

```sql
-- pgTAP: invoice template seed (T3C-S32). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  4::bigint,
  'seed creates one invoice template per company'
);

select is(
  (select count(distinct t.company_id) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  4::bigint,
  'every seeded template belongs to a different company'
);

select is(
  (select count(*) from public.companies c where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and not exists (select 1 from public.invoice_templates t where t.company_id = c.id)),
  0::bigint,
  'every company has a template'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')
      and t.template ilike '<!doctype html>%' and t.template ilike '%</html>%' and t.template ilike '%<style>%'),
  4::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies where name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and invoice_email is not null and gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false),
  4::bigint,
  'every seeded template is version 1 and not a draft'
);

select * from finish();
rollback;
```

### Step 3. Gate

```bash
pnpm db:reset && pnpm test:db
```

**Expect:** `db:reset` exits 0; `pnpm test:db` ends with `Result: PASS`; `invoice_templates_seed.test.sql` runs 6 tests. If the seed fails on a `gst_percent` or constraint error, stop and report the value.

```bash
python3 -I - <<'EOF'
import pathlib
sql = pathlib.Path('supabase/seeds/21_invoice_templates.sql').read_text()
for slug in ('tidy-team', 'total-home-care', 'maids-in-pink', 'diamond-mip'):
    html = pathlib.Path(f'supabase/seeds/invoice_templates/{slug}.html').read_text()
    assert html in sql, slug + ' differs from the seed'
print('ok')
EOF
```

**Expect:** `ok`. An `AssertionError` means a pasted page differs from its file: stop and report.

### Step 4. Assets (do only if an Assets cell in the Inputs table is not `none`; otherwise skip to Step 5)

Copy each company's assets into `supabase/storage/invoice-assets/<company id>/` (for example `supabase/storage/invoice-assets/b0000000-0000-0000-0000-000000000002/logo.png`), with the file names the page uses after `{{assets_url}}/`.

In `supabase/config.jsonc`, insert this block on its own lines directly above the line `    // Allow connections via S3 compatible clients`:

```
    "buckets": {
      "invoice-assets": {
        "public": true,
        "file_size_limit": "5MiB",
        "allowed_mime_types": ["image/png", "image/jpeg", "image/webp", "image/gif", "font/woff2", "font/woff"],
        "objects_path": "./storage/invoice-assets"
      }
    },

```

**Gate:** `pnpm db:reset && pnpm exec supabase seed buckets`
**Expect:** both exit 0, and `seed buckets` reports uploading every asset file to `invoice-assets` (if the subcommand does not exist, stop and report).

### Step 5. Final gate

```bash
git status --short
```

**Expect:** only `supabase/seeds/invoice_templates/` (the four pages), `supabase/seeds/21_invoice_templates.sql`, `supabase/seeds/02_companies.sql`, `supabase/config.jsonc`, `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`, `supabase/tests/database/invoice_templates_seed.test.sql`, this plan file, the pre-existing `deno.lock`, and, only if Step 4 was done, `supabase/storage/invoice-assets/`.

## Rollback

- Before commit: `git switch main && git branch -D feat/T3C-S32-Invoice-Templates-Seed`, then `pnpm db:reset`.
- After merge: restore `02_companies.sql` to its previous content, delete `21_invoice_templates.sql`, `supabase/seeds/invoice_templates/`, `supabase/storage/invoice-assets/` (if any) and the `config.jsonc`, `AGENTS.md` and doc lines in a new commit. Uploaded local files vanish with the next `pnpm db:reset`. Seeded rows are local only.

## Conventional commits

Branch: `feat/T3C-S32-Invoice-Templates-Seed` (from `main`). Stage explicit paths only. Every commit ends with:

```
Refs: T3C-S32

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `feat(db): seed a starting invoice template per company`
   Files: `supabase/seeds/invoice_templates/`, `supabase/seeds/21_invoice_templates.sql`, `supabase/seeds/02_companies.sql`, `supabase/config.jsonc`
2. `test(db): cover the invoice template seed`
   Files: `supabase/tests/database/invoice_templates_seed.test.sql`
3. `docs(agents): list the invoice templates seed`
   Files: `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`
4. Only if Step 4 was done: `feat(db): seed the invoice template assets`
   Files: `supabase/storage/invoice-assets/`
5. `docs(plans): add T3C-S32 plan`
   Files: `.claude/plans/T3C-S32-Invoice-Templates-Seed.md`

PR title: `feat(db): seed invoice templates` (body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). Merge with a normal merge commit.
