# T3C-F79 Seed four invoice template styles for The Tidy Team

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. **This plan runs after T3C-B73** (`.claude/plans/T3C-B73-Invoices-Backend.md`) is implemented: step 0 checks it. Every database gate runs against the **local** stack only. The four pages, the seed, the pgTAP test and the Deno test below were run when this plan was written (see Facts 14); paste them byte for byte, the gates compare SHA-256 sums.

> **Later changes (2026-12-09).** Each Tidy Team page now prints a default note when the invoice has
> none (`{{^notes}}`: closing line, business and licence numbers), an invoice's own
> `{{#terms_and_conditions}}` or the default sentence "Please make the payment by the due date.", and
> `{{invoice_title}}` in `<title>`. The old payment-email paragraph is gone. `21_invoice_templates.sql`
> and the other styles use `{{invoice_title}}` and `Invoice #` too. Current source: the four
> `supabase/seeds/invoice_templates/tidy-team-*.html` pages,
> `supabase/seeds/24_invoice_template_styles.sql` and
> `docs/architecture/0018-Invoice-Templates.md`; the pages below are the original plan.

## User story

As an Admin, I want ready-made invoice templates, with a proper table of invoice lines, for each style we support, so that the Style picker has four looks to choose from and each prints as a polished PDF.

## Acceptance criteria (QA)

1. The Tidy Team has four templates, `classic`, `modern`, `two-tone` and `bold-header`, each version 1, approved (`draft = false`) and not locked, each one HTML page with its CSS in a `<style>` block. The Style picker (T3C-F75) shows Classic, Modern, Two-Tone and Bold Header.
2. Each follows its invoify layout. Classic: logo and company name (accent) on the left, a large "INVOICE" and the number on the right, From and Bill to side by side, the dates, a ruled line table, plain totals, notes and payment, a footer. Modern: logo left, "INVOICE" right, a thick full-width accent rule under the header, From and Bill to, the dates on the right, a ruled table, totals. Two-Tone: a full-bleed header in a light tint of the accent (logo, company name and address, an accent "INVOICE", the dates), Bill to, the table, totals in a rounded tinted panel. Bold Header: a full-bleed solid accent band with white text (logo on a white plate, company name, spaced "INVOICE", the number), Bill to and the dates side by side, a table with a filled header row, totals with the total row filled with a tint.
3. The line table has the columns Description, Qty, Rate and Amount, one row per invoice line (`{{#lines}}`); the numbers are right-aligned; the header row repeats on every printed page; one line, eight lines, 40 lines and a very long word in a description all lay out without overflow.
4. Optional blocks show only when set and leave no empty heading or gap: notes, the due date, the bill-to address, the issuer's address and email, the PAID stamp with the paid date, method and reference (each part only when set), and the VOID mark. A paid or void invoice does not ask for payment.
5. The pages use only `{{name}}` (never `{{{ }}}` or `{{& }}`); a pgTAP test scans every seeded template and fails on one.
6. The page `<title>` is the invoice number (`Invoice #` for an unsaved draft), so "Save as PDF" names the file after it.
7. The brand accent (berry-600 `#b61f47`) is baked in, with a 90% tint (`#f8e9ed`) for Two-Tone and Bold Header; text on the solid band is white (contrast about 6:1). One brand font, Figtree, loads from `{{assets_url}}`.
8. Print: A4, no side margins so the bands reach the paper edge, no top margin on the first page, `print-color-adjust: exact` (so colours print even with "Background graphics" off), a short invoice fits on one page, a long one breaks between rows, and the totals block never splits. Checked in headless Chromium when this plan was written; step 10 checks Chrome, Safari and Firefox print preview by eye.
9. No script, no stylesheet link, no import and no request except files in `{{assets_url}}`; the pages work in the app's `<iframe sandbox="allow-modals">`.
10. A missing logo or font leaves a readable page: no broken-image icon, the company name as text, system fonts.
11. The seed is `supabase/seeds/24_invoice_template_styles.sql`, loaded through `seed.sql_paths` in `supabase/config.jsonc`, local only (it says so), safe to run twice; the pages are the files `supabase/seeds/invoice_templates/tidy-team-<variant>.html`; no template has a `default` variant.
12. After `pnpm db:reset`, The Tidy Team has exactly four current templates, one per variant, and `invoice_templates_seed.test.sql` proves it and that a second `modern` version 1 is rejected. The Deno test `supabase/functions/render-invoice/templates.test.ts` renders every variant with 1, 8 and 40 lines and proves no `{{` is left and that the seed holds every page unchanged. `pnpm test:all` passes.
13. `AGENTS.md` (seed list), `docs/architecture/0006-Local-Seed-Data.md` and `docs/architecture/0018-Invoice-Templates.md` describe the new seed.

## Why

T3C-B73 gives templates a style (`invoice_templates.variant`) and a real line table (`{{#lines}}`), but the only seeded Tidy Team page is the old one: one style, the lines as a block of text (`{{line_items}}`), Letter paper and no print rules. The Style picker needs four approved styles to choose from, and each must print as a clean PDF from the browser.

## Files of this plan

This plan creates no file under `src/features/invoices/` (the frontend plans T3C-F74 to F78 own that folder). It owns:

| File                                                                 | Change                                   |
| -------------------------------------------------------------------- | ---------------------------------------- |
| `supabase/seeds/invoice_templates/tidy-team-classic.html`            | new                                      |
| `supabase/seeds/invoice_templates/tidy-team-modern.html`             | new                                      |
| `supabase/seeds/invoice_templates/tidy-team-two-tone.html`           | new                                      |
| `supabase/seeds/invoice_templates/tidy-team-bold-header.html`        | new                                      |
| `supabase/seeds/invoice_templates/tidy-team.html`                    | deleted                                  |
| `supabase/seeds/24_invoice_template_styles.sql`                      | new (generated once from the four pages) |
| `supabase/seeds/21_invoice_templates.sql`                            | comment only                             |
| `supabase/config.jsonc`                                              | one seed path                            |
| `supabase/tests/database/invoice_templates_seed.test.sql`            | replaced                                 |
| `supabase/functions/render-invoice/templates.test.ts`                | new                                      |
| `package.json`                                                       | `test:fn` gets `--allow-read`            |
| `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`, `0018-...` | the seed list and the template docs      |

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`. T3C-B73 is not implemented yet: `supabase/migrations/0078_invoices_billing.sql` does not exist. This plan needs what B73 adds: `invoice_templates.variant` (`text not null default 'classic'`), the unique key `invoice_templates_company_id_variant_version_key (company_id, variant, version)`, the seed `supabase/seeds/23_invoices.sql` (its demo invoices use The Tidy Team's `classic` version 1 row), `supabase/functions/render-invoice/render.ts` and `view.ts`, and B73's new text of `docs/architecture/0018-Invoice-Templates.md`.
2. `supabase/seeds/21_invoice_templates.sql` (1014 lines) inserts `(company_id, template, draft, version)` with no `variant`, so every row is `classic`. Line 4 is `-- CSS inside a <style> block. The pages are also kept as files in supabase/seeds/invoice_templates/.`; lines 10 to 286 are The Tidy Team's page; line 1014 is the `on conflict` line that B73 step 2 changes to `on conflict (company_id, variant, version) do nothing;`.
3. `supabase/seeds/invoice_templates/tidy-team.html` is byte-identical to the Tidy Team block of seed 21 (checked with `diff`). It uses `{{line_items}}` (line 242), `<title>Invoice {{invoice_number}}</title>` (line 6) and `size: Letter` (line 207). Outside `.claude/plans/` nothing refers to it.
4. `supabase/tests/database/invoice_templates_seed.test.sql` has `select plan(6);` (line 5); its first assertion expects `4::bigint` templates for the four seeded companies (line 9), which fails once The Tidy Team has four.
5. `supabase/config.jsonc:82-105` is `sql_paths`; after B73 step 5 its last entry is `        "./seeds/23_invoices.sql"`, followed by `      ]`.
6. `AGENTS.md:41-46` is the `seeds/` entry of the Layout; after B73 step 11 its last two lines are `19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details,` and `23_invoices`.
7. `docs/architecture/0006-Local-Seed-Data.md:30-31` are the items `8.` (`21_invoice_templates.sql`) and `9.` (`22_company_billing_details.sql`). B73 adds no item for `23_invoices.sql`, so this plan adds `10.` and `11.`.
8. `package.json:21` is `"test:fn": "deno test --allow-env --allow-net --node-modules-dir=none supabase/functions/ || (echo 'No Deno tests found' && exit 0)",` and `.github/workflows/ci.yml:77` runs `pnpm test:fn`. The new Deno test reads the seed files, so it needs `--allow-read`. (The `|| echo` part makes the script pass even when a test fails, B73 Fact 7, so the gates call `deno test` directly.)
9. B73's `render.ts` fills a template with `mustache@4.2.0`, which HTML-escapes every `{{name}}`, `/` included (`/` becomes `&#x2F;`). Inside a `<style>` element the browser does not decode entities, so `url('{{assets_url}}/x.woff2')` in CSS gives a broken URL; in an attribute (`src`, `href`) it works. B73's `view.ts` `buildView` passes `notes` as `false` when empty, `paid` as `false` or `{ paid_on, payment_method, payment_reference }` (the last two `''` when not set), `voided` as a boolean, and `due_date`, `bill_to_address`, `company_address`, `invoice_email` as `''` when not set. Mustache treats `''` and `false` as an empty section. `assetsBaseUrl` is `<base>/storage/v1/object/public/invoice-assets/<company id>`, without a trailing slash.
10. Brand tokens: `src/shared/brand/theme.ts:9-21` (`#b61f47` primary, `#79112d` hover, `#3e2318` text, `#6b402f` secondary text, `#0b6b7a` success, `#b3260b` error, `#f7f7f7` ground). The font files are `src/shared/brand/fonts/Figtree-Variable.woff2` and `Anton-Regular.woff2`; B73's 0018 names `Figtree-Variable.woff2` as the font in a company's asset folder.
11. The Tidy Team is company `b0000000-0000-0000-0000-000000000001` (`supabase/seeds/02_companies.sql`).
12. `pnpm format:check` (`prettier --check .`) covers `supabase/seeds/invoice_templates/*.html`. On `main`, `diamond-mip.html` already fails it; this plan does not touch that file.
13. `eslint.config.js:32` ignores `supabase/functions/**/*.ts`, and the `tsconfig` files include only `src` and `vite.config.ts`, so `pnpm lint` and `pnpm typecheck` do not see the Deno test.
14. Verification done when this plan was written, with no change kept in the repo or the local database:
    - The four pages rendered with B73's real `view.ts` and `render.ts` (under Node, `mustache@4.2.0`) for 1, 8 and 40 lines, with and without notes, due date, payment and void, a client and a company bill-to, a draft with no number, no email and no address; the Deno test of step 8 passed (29 tests) under Node with a shim for `Deno` and `jsr:@std/assert`. **Deno is not installed on the machine that wrote this plan**, so step 8 is its first run under Deno.
    - Headless Chromium (Playwright) screenshots and PDFs, printed with "background graphics" off: the bands reach the paper edges, the line header repeats on pages 2 and 3 of the 40-line invoice, the totals are not split, the 1- and 8-line invoices fit one A4 page, the VOID mark prints on every page, colours print. With the logo and font missing the page falls back to the company name and system fonts. Inside `<iframe sandbox="allow-modals" srcdoc>` 600 px wide the font and logo load (served with `Access-Control-Allow-Origin: *`) and the narrow layout stacks.
    - In one rolled-back transaction each on the local database: B73's `0078`, seed 21 with B73's `on conflict` line, seed 23, then seed 24 **twice** (first `INSERT 0 4`, second `INSERT 0 0`), then one pgTAP file: the new `invoice_templates_seed.test.sql` (13 assertions), `invoice_templates.test.sql` (31), B73's `invoices_seed.test.sql` (7) and `rbac.test.sql` (36) pass. With the classic row locked first, seed 24 leaves it alone without an error.
    - **Found while verifying, not caused by this plan:** B73's new `invoices.test.sql` fails 5 of 89 assertions (35, 36, 64, 65, 66) when seed 23's demo invoices are loaded, which is how `pnpm test:db` runs after `pnpm db:reset`. It passes on a database without seed 23. See step 6.

## Decisions already made (do not reopen)

- The pages are `supabase/seeds/invoice_templates/tidy-team-<variant>.html`: the folder also holds the other companies' pages (named by company), so the company stays in the name.
- `tidy-team.html` is deleted, so each Tidy Team row has exactly one file. Seed 21 is not rewritten: its Tidy Team block stays as the classic row's starting value (seed 23 needs that row to exist before seed 24 runs), and its comment says seed 24 replaces it.
- Seed 24 is one `insert ... on conflict (company_id, variant, version) do update set template = excluded.template where not t.locked and t.template is distinct from excluded.template`: it inserts the three new styles and gives the classic row its new page; a locked row is never touched; a second run changes nothing. The company is the fixed id `b0000000-0000-0000-0000-000000000001`.
- How the SQL holds a file: the seed is **generated once** by the Python command in step 3 (the pages pasted between `$html$` tags, as seed 21 does), and the committed Deno test fails whenever a page in the seed differs from its file. There is no generator script in the repo; to change a page, edit the file and run the step 3 command again.
- The check that renders every variant is a Deno test next to the renderer (`supabase/functions/render-invoice/templates.test.ts`), not vitest: it uses the function's own `render.ts` and the real `mustache`. `test:fn` gets `--allow-read` for it.
- A4 (the ticket says so). `@page { size: A4; margin: 14mm 0 }` and `@page :first { margin-top: 0 }`: no side margins, so bands bleed; the sheet's own padding (16 mm) makes the side margins; pages 2 and later get 14 mm top and bottom.
- Asset links: the logo is `<img src="{{assets_url}}/logo.png" alt="">` (an attribute, so the escaping of Fact 9 is harmless). The font is `url('Figtree-Variable.woff2')` in CSS, resolved through `<base href="{{assets_url}}/" />` in `<head>`. `alt=""` makes a missing logo render as nothing.
- One font, Figtree, for everything (weights 300 to 900 from the variable file). Anton is not loaded; "INVOICE" is Figtree, uppercased by CSS.
- Colours are the brand tokens; the tint `#f8e9ed` is berry-600 mixed 90% with white (invoify's `tint(accent, 0.9)`). PAID uses the success teal `#0b6b7a`, VOID the danger red `#b3260b` at 25% opacity.
- The VOID mark is `position: fixed`, so it prints on every page. A paid invoice shows a PAID stamp and "Paid on DATE by METHOD, reference REF." next to the totals; a paid or void invoice hides the payment request. The total row is labelled "Total (CAD)".
- The other companies' templates are unchanged and keep using `{{line_items}}` (B73 still fills it).

**Open questions (do not block):**

- How the logo and font get into `invoice-assets/<company id>/` locally. Seeds are SQL and cannot upload to Storage, so after `pnpm db:reset` the pages show the company name and system fonts. Options: upload once by hand in Studio (`http://127.0.0.1:54323`, Storage, `invoice-assets`, folder `b0000000-0000-0000-0000-000000000001`, files `logo.png` and `Figtree-Variable.woff2`), or a later ticket that adds a `[storage.buckets.invoice-assets]` `objects_path` to `supabase/config.jsonc` so the CLI uploads a committed folder on start.
- Whether Supabase Storage answers the font request from the sandboxed (opaque-origin) iframe with `Access-Control-Allow-Origin`. A font needs CORS; the logo does not. Check in step 10 once a font is uploaded.
- Letter or A4: The Tidy Team is in Canada, where Letter is usual, and the old page used Letter. The ticket asks for A4; changing it is one line per page (`size: A4` to `size: Letter`).
- Firefox and Safari support for `@page :first`. Without it the first page keeps a 14 mm white strip above the band; nothing else changes.

## Out of scope

- A template editor or upload screen; a per-invoice accent, font or density picker; other invoify layouts; new templates for the other companies; the hosted (UAT) environment; uploading Storage assets.
- Fixing B73's `invoices.test.sql` (Facts 14, step 6).

## Steps

### Step 0. Branch and preconditions

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F79-Invoice-Templates-Seed
ls supabase/migrations/0078_invoices_billing.sql supabase/seeds/23_invoices.sql supabase/functions/render-invoice/render.ts supabase/functions/render-invoice/view.ts
grep -c 'on conflict (company_id, variant, version) do nothing;' supabase/seeds/21_invoice_templates.sql
grep -c '23_invoices' supabase/config.jsonc AGENTS.md
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
deno --version
git status --short
```

**Expect:** the branch is created; the four paths are listed; `1`; `supabase/config.jsonc:1` and `AGENTS.md:1`; one line `supabase_db_dispatch-tracker` (if not, run `pnpm db:start` and repeat); a line starting `deno 2.`. **If a path is missing or a count is `0`, B73 is not in place: stop and report.** Note the `git status` output: any file it lists already (for example a local change in `package.json`) must not be staged by this plan. No backup is needed: this plan only changes local seed data, and `pnpm db:reset` rebuilds it.

### Step 1. The four pages

Create these four files with exactly this content.

`supabase/seeds/invoice_templates/tidy-team-classic.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice, Classic style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --paid: #0b6b7a;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 16mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .sheet {
        padding: var(--pad);
      }

      .head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--gap);
      }

      .sender {
        margin-top: 2mm;
        color: var(--accent);
        font-size: 13pt;
        font-weight: 600;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        font-size: 22pt;
        font-weight: 600;
        letter-spacing: -0.01em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .title p {
        margin-top: 1mm;
        color: var(--muted);
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: var(--gap);
        margin-top: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .party-right {
        text-align: right;
      }

      .meta {
        margin-top: var(--gap);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 2px solid var(--accent);
      }

      @media print {
        .sheet {
          padding: var(--pad) var(--pad) 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="head">
        <div>
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
        </div>
        <div class="title">
          <h1>Invoice</h1>
          <p>{{invoice_number}}</p>
        </div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}}
        </div>
        <div class="party party-right">
          <p class="label">Bill to</p>
          <p class="name">{{client_full_name}}</p>
          {{#bill_to_address}}
          <p>{{bill_to_address}}</p>
          {{/bill_to_address}}
        </div>
      </section>

      <section class="meta">
        <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
        <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
        {{#due_date}}
        <p><span>Due date:</span> <span>{{due_date}}</span></p>
        {{/due_date}}
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="desc" scope="col">Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="desc">{{description}}</td>
            <td class="num">{{quantity}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num amount">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        {{#paid}}
        <div class="paid">
          <p class="stamp">Paid</p>
          <p>
            Paid on {{paid_on}}{{#payment_method}} by
            {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
            {{payment_reference}}{{/payment_reference}}.
          </p>
        </div>
        {{/paid}}
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{#notes}}
        <div>
          <p class="label">Notes</p>
          <p class="text">{{notes}}</p>
        </div>
        {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
        <div>
          <p class="label">Payment</p>
          <p>
            Please send your payment to
            <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
            {{due_date}}{{/due_date}}.
          </p>
        </div>
        {{/invoice_email}}{{/voided}}{{/paid}}
      </section>

      <footer class="foot">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
```

`supabase/seeds/invoice_templates/tidy-team-modern.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice, Modern style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --paid: #0b6b7a;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 16mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .sheet {
        padding: var(--pad);
      }

      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: 4mm var(--gap);
      }

      .sender {
        font-size: 13pt;
        font-weight: 600;
      }

      .head h1 {
        font-size: 24pt;
        font-weight: 700;
        letter-spacing: -0.01em;
        line-height: 1;
        text-transform: uppercase;
      }

      .bar {
        height: 2mm;
        margin-top: 4mm;
        border-radius: 1mm;
        background: var(--accent);
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: var(--gap);
        margin-top: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .party-right {
        text-align: right;
      }

      .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-top: var(--gap);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 2px solid var(--accent);
        color: var(--accent);
      }

      @media print {
        .sheet {
          padding: var(--pad) var(--pad) 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header>
        <div class="head">
          <div>
            <img class="logo" src="{{assets_url}}/logo.png" alt="" />
            <p class="sender">{{company_name}}</p>
          </div>
          <h1>Invoice</h1>
        </div>
        <div class="bar"></div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}}
        </div>
        <div class="party party-right">
          <p class="label">Bill to</p>
          <p class="name">{{client_full_name}}</p>
          {{#bill_to_address}}
          <p>{{bill_to_address}}</p>
          {{/bill_to_address}}
        </div>
      </section>

      <section class="meta">
        <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
        <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
        {{#due_date}}
        <p><span>Due date:</span> <span>{{due_date}}</span></p>
        {{/due_date}}
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="desc" scope="col">Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="desc">{{description}}</td>
            <td class="num">{{quantity}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num amount">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        {{#paid}}
        <div class="paid">
          <p class="stamp">Paid</p>
          <p>
            Paid on {{paid_on}}{{#payment_method}} by
            {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
            {{payment_reference}}{{/payment_reference}}.
          </p>
        </div>
        {{/paid}}
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{#notes}}
        <div>
          <p class="label">Notes</p>
          <p class="text">{{notes}}</p>
        </div>
        {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
        <div>
          <p class="label">Payment</p>
          <p>
            Please send your payment to
            <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
            {{due_date}}{{/due_date}}.
          </p>
        </div>
        {{/invoice_email}}{{/voided}}{{/paid}}
      </section>

      <footer class="foot">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
```

`supabase/seeds/invoice_templates/tidy-team-two-tone.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice, Two-Tone style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --paid: #0b6b7a;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 16mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .band {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4mm var(--gap);
        padding: 12mm var(--pad) 10mm;
        background: var(--tint);
      }

      .sender {
        margin-top: 2mm;
        font-size: 13pt;
        font-weight: 600;
      }

      .band .brand p:not(.sender) {
        color: var(--muted);
      }

      .band .right {
        text-align: right;
      }

      .band h1 {
        color: var(--accent);
        font-size: 24pt;
        font-weight: 700;
        letter-spacing: -0.01em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .band .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-top: 2mm;
      }

      .content {
        padding: var(--gap) var(--pad) var(--pad);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .panel {
        padding: 4mm 5mm;
        border-radius: 3mm;
        background: var(--tint);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 1px solid var(--rule-strong);
        color: var(--accent);
      }

      @media print {
        .content {
          padding-bottom: 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="band">
        <div class="brand">
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}}
        </div>
        <div class="right">
          <h1>Invoice</h1>
          <div class="meta">
            <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </div>
      </header>

      <div class="content">
        <section>
          <div class="party">
            <p class="label">Bill to</p>
            <p class="name">{{client_full_name}}</p>
            {{#bill_to_address}}
            <p>{{bill_to_address}}</p>
            {{/bill_to_address}}
          </div>
        </section>

        <table class="lines">
          <thead>
            <tr>
              <th class="desc" scope="col">Description</th>
              <th class="num qty" scope="col">Qty</th>
              <th class="num" scope="col">Rate</th>
              <th class="num" scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {{#lines}}
            <tr>
              <td class="desc">{{description}}</td>
              <td class="num">{{quantity}}</td>
              <td class="num">{{unit_price}}</td>
              <td class="num amount">{{amount}}</td>
            </tr>
            {{/lines}}
          </tbody>
        </table>

        <section class="summary">
          {{#paid}}
          <div class="paid">
            <p class="stamp">Paid</p>
            <p>
              Paid on {{paid_on}}{{#payment_method}} by
              {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
              {{payment_reference}}{{/payment_reference}}.
            </p>
          </div>
          {{/paid}}
          <div class="panel">
            <table class="totals">
              <tbody>
                <tr>
                  <th scope="row">Subtotal</th>
                  <td>{{subtotal}}</td>
                </tr>
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          {{#notes}}
          <div>
            <p class="label">Notes</p>
            <p class="text">{{notes}}</p>
          </div>
          {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
          <div>
            <p class="label">Payment</p>
            <p>
              Please send your payment to
              <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
              {{due_date}}{{/due_date}}.
            </p>
          </div>
          {{/invoice_email}}{{/voided}}{{/paid}}
        </section>

        <footer class="foot">
          <p>Thank you for choosing {{company_name}}.</p>
        </footer>

        {{#voided}}
        <p class="void">Void</p>
        {{/voided}}
      </div>
    </main>
  </body>
</html>
```

`supabase/seeds/invoice_templates/tidy-team-bold-header.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice, Bold Header style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --paid: #0b6b7a;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 16mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .band {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4mm var(--gap);
        padding: 12mm var(--pad);
        background: var(--accent);
        color: #fff;
      }

      .band .logo {
        border-radius: 1.5mm;
        background: #fff;
      }

      .sender {
        margin-top: 2mm;
        font-size: 13pt;
        font-weight: 600;
      }

      .band .right {
        text-align: right;
      }

      .band .word {
        font-size: 26pt;
        font-weight: 700;
        letter-spacing: 0.2em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .band .right p:last-child {
        margin-top: 1mm;
        opacity: 0.9;
      }

      .content {
        padding: var(--gap) var(--pad) var(--pad);
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
      }

      .lines th {
        padding: 2mm;
        background: var(--accent);
        color: #fff;
      }

      .lines td.desc {
        padding-left: 2mm;
      }

      .lines td.amount {
        padding-right: 2mm;
      }

      .totals th,
      .totals td {
        padding-right: 3mm;
        padding-left: 3mm;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2mm;
        padding-bottom: 2mm;
        background: var(--tint);
        color: var(--accent-dark);
      }

      .totals .grand th {
        border-radius: 1.5mm 0 0 1.5mm;
      }

      .totals .grand td {
        border-radius: 0 1.5mm 1.5mm 0;
      }

      @media print {
        .content {
          padding-bottom: 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="band">
        <div>
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
        </div>
        <div class="right">
          <p class="word">Invoice</p>
          <p>{{invoice_number}}</p>
        </div>
      </header>

      <div class="content">
        <section class="parties">
          <div class="party">
            <p class="label">Bill to</p>
            <p class="name">{{client_full_name}}</p>
            {{#bill_to_address}}
            <p>{{bill_to_address}}</p>
            {{/bill_to_address}}
          </div>
          <div class="meta">
            <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </section>

        <table class="lines">
          <thead>
            <tr>
              <th class="desc" scope="col">Description</th>
              <th class="num qty" scope="col">Qty</th>
              <th class="num" scope="col">Rate</th>
              <th class="num" scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {{#lines}}
            <tr>
              <td class="desc">{{description}}</td>
              <td class="num">{{quantity}}</td>
              <td class="num">{{unit_price}}</td>
              <td class="num amount">{{amount}}</td>
            </tr>
            {{/lines}}
          </tbody>
        </table>

        <section class="summary">
          {{#paid}}
          <div class="paid">
            <p class="stamp">Paid</p>
            <p>
              Paid on {{paid_on}}{{#payment_method}} by
              {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
              {{payment_reference}}{{/payment_reference}}.
            </p>
          </div>
          {{/paid}}
          <div>
            <table class="totals">
              <tbody>
                <tr>
                  <th scope="row">Subtotal</th>
                  <td>{{subtotal}}</td>
                </tr>
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          {{#notes}}
          <div>
            <p class="label">Notes</p>
            <p class="text">{{notes}}</p>
          </div>
          {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
          <div>
            <p class="label">Payment</p>
            <p>
              Please send your payment to
              <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
              {{due_date}}{{/due_date}}.
            </p>
          </div>
          {{/invoice_email}}{{/voided}}{{/paid}}
        </section>

        <footer class="foot">
          <p>Thank you for choosing {{company_name}}.</p>
        </footer>

        {{#voided}}
        <p class="void">Void</p>
        {{/voided}}
      </div>
    </main>
  </body>
</html>
```

**Gate:**

```bash
shasum -a 256 supabase/seeds/invoice_templates/tidy-team-*.html
pnpm exec prettier --check supabase/seeds/invoice_templates/tidy-team-*.html
grep -lE '\{\{\{|\{\{&|\$html\$|<script' supabase/seeds/invoice_templates/tidy-team-*.html | wc -l
```

**Expect:**

```
77a10cb374730f3d335c2a35fa45ab1577232a33127b8f8f00d97b7908cedf32  supabase/seeds/invoice_templates/tidy-team-bold-header.html
2c2fc1b9195d838aae6190924eac6b2d7ccc8d4343c5530b994468a6dcb8f015  supabase/seeds/invoice_templates/tidy-team-classic.html
20e3c3b4e4b264bf2aeecf0d47fce6734bbcd2a782cb8c815566bb9c6d8e8a02  supabase/seeds/invoice_templates/tidy-team-modern.html
039c5dab83f1b7358a26f61f435ae5712be77528724ed16cb24fde9058f278e1  supabase/seeds/invoice_templates/tidy-team-two-tone.html
```

then `All matched files use Prettier code style!`, then `0`. A different sum means the file is not a byte-for-byte copy (check the final newline): fix the copy, not the content.

### Step 2. Retire the old Tidy Team page

```bash
git rm supabase/seeds/invoice_templates/tidy-team.html
```

In `supabase/seeds/21_invoice_templates.sql`, find (line 4):

```
-- CSS inside a <style> block. The pages are also kept as files in supabase/seeds/invoice_templates/.
```

replace with:

```
-- CSS inside a <style> block. The other companies' pages are also kept as files in
-- supabase/seeds/invoice_templates/. The Tidy Team page below is only the starting value of its classic
-- row: 24_invoice_template_styles.sql replaces it with invoice_templates/tidy-team-classic.html.
```

**Gate:** `ls supabase/seeds/invoice_templates && grep -c '24_invoice_template_styles' supabase/seeds/21_invoice_templates.sql`

**Expect:** `diamond-mip.html`, `maids-in-pink.html`, `tidy-team-bold-header.html`, `tidy-team-classic.html`, `tidy-team-modern.html`, `tidy-team-two-tone.html`, `total-home-care.html` (no `tidy-team.html`), then `1`.

### Step 3. Generate the seed

Run from the repo root (it writes `supabase/seeds/24_invoice_template_styles.sql`):

```bash
python3 - <<'PY'
import pathlib

seeds = pathlib.Path('supabase/seeds')
header = """-- Local development seed: invoice template styles. NEVER run against a hosted project.

-- The Tidy Team's four invoice styles (T3C-F79): classic, modern, two-tone and bold-header, each version 1,
-- approved (draft = false) and not locked. Each page is a verbatim copy of
-- supabase/seeds/invoice_templates/tidy-team-<variant>.html, which is the file to edit; the Deno test
-- supabase/functions/render-invoice/templates.test.ts fails when a copy here differs from its file.
-- Runs after 21_invoice_templates.sql (which made the classic row with the older page) and 23_invoices.sql
-- (whose demo invoices use that row): the classic row gets the new page, the other three are inserted.
-- A locked row is left as it is. Safe to run more than once.
insert into public.invoice_templates as t (company_id, variant, version, draft, template)
select 'b0000000-0000-0000-0000-000000000001', v.variant, 1, false, v.template
from (values
"""
variants = ['classic', 'modern', 'two-tone', 'bold-header']
rows = []
for variant in variants:
    html = (seeds / 'invoice_templates' / f'tidy-team-{variant}.html').read_text()
    assert '$html$' not in html, variant
    rows.append(f"  ('{variant}', $html${html}$html$)")
footer = """
) as v (variant, template)
on conflict (company_id, variant, version) do update
  set template = excluded.template
  where not t.locked and t.template is distinct from excluded.template;
"""
(seeds / '24_invoice_template_styles.sql').write_text(header + ',\n'.join(rows) + footer)
print('wrote', seeds / '24_invoice_template_styles.sql')
PY
```

**Gate:**

```bash
shasum -a 256 supabase/seeds/24_invoice_template_styles.sql
grep -c '\$html\$' supabase/seeds/24_invoice_template_styles.sql
head -1 supabase/seeds/24_invoice_template_styles.sql
```

**Expect:** the script prints `wrote supabase/seeds/24_invoice_template_styles.sql`; then `e54b380800459838d0f045261498ee333c50a201c178f16d7e84c6aaf4be411d  supabase/seeds/24_invoice_template_styles.sql`; then `8`; then `-- Local development seed: invoice template styles. NEVER run against a hosted project.`. If the script stops with an `AssertionError`, a page contains `$html$`: stop and report.

### Step 4. Load the seed on reset

In `supabase/config.jsonc`, find:

```
        "./seeds/23_invoices.sql"
      ]
```

replace with:

```
        "./seeds/23_invoices.sql",
        "./seeds/24_invoice_template_styles.sql"
      ]
```

**Gate:** `pnpm exec prettier --check supabase/config.jsonc && grep -c '24_invoice_template_styles' supabase/config.jsonc`

**Expect:** `All matched files use Prettier code style!`, then `1`.

### Step 5. The seed test

Replace the whole of `supabase/tests/database/invoice_templates_seed.test.sql` with:

```sql
-- pgTAP: invoice template seed (T3C-S32, four Tidy Team styles since T3C-F79). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  7::bigint,
  'seed creates four templates for The Tidy Team and one for each other company'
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
  7::bigint,
  'every seeded template is a full HTML page with its CSS inside'
);

select is(
  (select count(*) from public.companies c join public.company_billing_details b on b.company_id = c.id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and b.invoice_email is not null and b.gst_percent is not null),
  4::bigint,
  'every seeded company has an invoice email and GST rate'
);

select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id where c.name in ('The Tidy Team', 'Total Home Care', 'Maids in Pink', 'Diamond MIP') and t.version = 1 and t.draft = false and t.locked = false),
  7::bigint,
  'every seeded template is version 1, approved and not locked'
);

select is(
  (select array_agg(variant order by variant) from (
     select distinct on (variant) variant from public.invoice_templates
      where company_id = 'b0000000-0000-0000-0000-000000000001' and not draft
      order by variant, version desc) current),
  array['bold-header', 'classic', 'modern', 'two-tone'],
  'The Tidy Team has one current template for each of the four styles'
);

select is(
  (select count(*) from public.invoice_templates where company_id <> 'b0000000-0000-0000-0000-000000000001' and company_id in (select id from public.companies where name in ('Total Home Care', 'Maids in Pink', 'Diamond MIP')) and variant <> 'classic'),
  0::bigint,
  'the other companies keep their one classic template'
);

select is(
  (select count(*) from public.invoice_templates where variant = 'default'),
  0::bigint,
  'no template has a variant named default'
);

select is(
  (select count(*) from public.invoice_templates where template ~ '\{\{\{|\{\{&'),
  0::bigint,
  'no template prints a value unescaped ({{{ }}} or {{& }})'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%<title>{{invoice_number}}</title>%'
     and template like '%{{#lines}}%{{description}}%{{quantity}}%{{unit_price}}%{{amount}}%{{/lines}}%'),
  4::bigint,
  'every Tidy Team template is titled by the invoice number and has a table of its lines'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template like '%{{#notes}}%' and template like '%{{#paid}}%' and template like '%{{#voided}}%'),
  4::bigint,
  'every Tidy Team template has the notes, paid and void sections'
);

select is(
  (select count(*) from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001'
     and template ~ '<script|<link|@import'),
  0::bigint,
  'no Tidy Team template loads a script, a stylesheet or an import'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, variant, version, draft, template) values ('b0000000-0000-0000-0000-000000000001', 'modern', 1, false, '<p>Duplicate</p>')$$,
  '23505',
  null,
  'a second modern version 1 for The Tidy Team is rejected'
);

select * from finish();
rollback;
```

### Step 6. Reset and run the database tests

```bash
pnpm db:reset && pnpm test:db
docker exec -i supabase_db_dispatch-tracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/seeds/24_invoice_template_styles.sql
docker exec supabase_db_dispatch-tracker psql -U postgres -tA -c "select variant, version, draft, locked from public.invoice_templates where company_id = 'b0000000-0000-0000-0000-000000000001' order by variant"
```

**Expect:** the reset succeeds; the line for `invoice_templates_seed.test.sql` ends `ok` (13 assertions); the run ends `Result: PASS`; the second command prints `INSERT 0 0` (a second run changes nothing); the third prints:

```
bold-header|1|f|f
classic|1|f|f
modern|1|f|f
two-tone|1|f|f
```

**If the only failures are in `invoices.test.sql` (assertions 35, 36, 64, 65 and 66), that is the B73 problem of Facts 14** (it counts the demo invoices of seed 23): stop and report it; do not change that test here. Any other failure: stop and report.

### Step 7. Commit the seed (phase 1)

```bash
git add supabase/seeds/invoice_templates/tidy-team-classic.html supabase/seeds/invoice_templates/tidy-team-modern.html supabase/seeds/invoice_templates/tidy-team-two-tone.html supabase/seeds/invoice_templates/tidy-team-bold-header.html supabase/seeds/24_invoice_template_styles.sql supabase/seeds/21_invoice_templates.sql supabase/config.jsonc supabase/tests/database/invoice_templates_seed.test.sql
git status --short
git commit
```

**Expect:** `git status --short` shows `D  supabase/seeds/invoice_templates/tidy-team.html` (staged by `git rm`) and the eight paths above as staged (`A` or `M`), and nothing else staged. Subject and footer are in "Conventional commits" below.

### Step 8. The render test

Create `supabase/functions/render-invoice/templates.test.ts`:

```ts
// Run with: deno test --allow-env --allow-net --allow-read supabase/functions/render-invoice/
// The Tidy Team's seeded invoice styles (T3C-F79): every page renders with 1, 8 and 40 lines, shows an optional
// block only when it is set, stays inside its asset folder, and is copied unchanged into its seed.
import { assert, assertEquals, assertMatch, assertStringIncludes } from 'jsr:@std/assert@1'
import { renderInvoice } from './render.ts'
import type { RenderInput, RenderLine } from './view.ts'

const VARIANTS = ['classic', 'modern', 'two-tone', 'bold-header']
const SEEDS = new URL('../../seeds/', import.meta.url)
const ASSETS = 'https://assets.example.test/invoice-assets/b0000000-0000-0000-0000-000000000001'

function readPage(variant: string): Promise<string> {
  return Deno.readTextFile(new URL(`invoice_templates/tidy-team-${variant}.html`, SEEDS))
}

function makeLines(count: number): RenderLine[] {
  return Array.from({ length: count }, (_, i) => ({
    description: i === 1 ? 'Deep clean, '.repeat(30) + 'end' : `Regular clean, visit ${i + 1}`,
    quantity: 2,
    unit_price: 60,
    amount: 120,
  }))
}

function input(overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    invoiceNumber: 'TT-20261201-01',
    invoiceDate: '2026-12-01',
    dueDate: null,
    notes: null,
    voided: false,
    issuer: {
      name: 'The Tidy Team',
      invoiceEmail: 'billing@tidyteam.example',
      address: {
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P 1J9',
        country_code: 'CA',
      },
    },
    billTo: { name: 'Alex Client', address: null },
    gstPercent: 5,
    subtotal: 120,
    gstAmount: 6,
    total: 126,
    lines: makeLines(1),
    paid: null,
    assetsUrl: ASSETS,
    ...overrides,
  }
}

const FULL: Partial<RenderInput> = {
  dueDate: '2026-12-15',
  notes: 'Gate code 1234.\nKeys under the mat.',
  billTo: {
    name: 'Total Home Care',
    address: {
      address_line_1: '200 Second Ave',
      address_line_2: 'Unit 4',
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0K1',
      country_code: 'CA',
    },
  },
  lines: makeLines(8),
  paid: { paidOn: '2026-12-02', method: 'Bank transfer', reference: 'EFT-0001' },
}

// The text a reader sees, with tags removed and spaces collapsed.
function text(html: string): string {
  return html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

function rowCount(html: string): number {
  return html.match(/<td class="desc">/g)?.length ?? 0
}

for (const variant of VARIANTS) {
  Deno.test(`${variant}: a short invoice shows no optional block`, async () => {
    const html = renderInvoice(await readPage(variant), input())
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertStringIncludes(html, '<title>TT-20261201-01</title>')
    assertEquals(rowCount(html), 1)
    const shown = text(html)
    for (const absent of ['Notes', 'Due date', 'Paid on', 'Void']) {
      assert(!shown.includes(absent), `"${absent}" is shown`)
    }
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
    assertStringIncludes(shown, 'Please send your payment to billing@tidyteam.example .')
  })

  Deno.test(`${variant}: a paid invoice with notes, a due date and a company bill-to`, async () => {
    const html = renderInvoice(await readPage(variant), input(FULL))
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(html), 8)
    const shown = text(html)
    assertStringIncludes(shown, 'Gate code 1234.')
    assertStringIncludes(shown, 'Due date: December 15, 2026')
    assertStringIncludes(shown, '200 Second Ave, Unit 4, Edmonton, AB, T5J 0K1, CA')
    assertStringIncludes(shown, 'Paid on December 2, 2026 by Bank transfer, reference EFT-0001.')
    assert(!shown.includes('Please send your payment'), 'a paid invoice still asks for payment')
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
  })

  Deno.test(`${variant}: a paid invoice without method or reference`, async () => {
    const paid = { paidOn: '2026-12-02', method: null, reference: null }
    const shown = text(renderInvoice(await readPage(variant), input({ paid })))
    assertStringIncludes(shown, 'Paid on December 2, 2026.')
  })

  Deno.test(`${variant}: a void invoice with 40 lines`, async () => {
    const html = renderInvoice(
      await readPage(variant),
      input({ lines: makeLines(40), voided: true }),
    )
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(html), 40)
    assertMatch(html, /<p class="void">Void<\/p>/)
    assert(
      !text(html).includes('Please send your payment'),
      'a void invoice still asks for payment',
    )
  })

  Deno.test(`${variant}: an unsaved draft is titled "Invoice #"`, async () => {
    const html = renderInvoice(await readPage(variant), input({ invoiceNumber: null }))
    assertStringIncludes(html, '<title>Invoice #</title>')
  })

  Deno.test(`${variant}: values are escaped`, async () => {
    const lines = [{ description: '<b>Oven</b>', quantity: 1, unit_price: 10, amount: 10 }]
    const html = renderInvoice(await readPage(variant), input({ lines }))
    assertStringIncludes(html, '&lt;b&gt;Oven&lt;&#x2F;b&gt;')
  })

  Deno.test(`${variant}: no script and no file outside the asset folder`, async () => {
    const page = await readPage(variant)
    assert(
      !/<script|<link|<iframe|@import|\son[a-z]+=/i.test(page),
      'a script, link or import is used',
    )
    for (const [, url] of page.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
      assert(
        /^(\{\{assets_url\}\}\/|mailto:\{\{invoice_email\}\}$)/.test(url),
        `${url} leaves the folder`,
      )
    }
    for (const [, url] of page.matchAll(/url\(\s*'?([^')]*)/g)) {
      assert(!url.includes(':') && !url.startsWith('/'), `${url} is not a file of the folder`)
    }
    assertStringIncludes(page, '<base href="{{assets_url}}/" />')
  })
}

Deno.test('the seed holds every page unchanged', async () => {
  const sql = await Deno.readTextFile(new URL('24_invoice_template_styles.sql', SEEDS))
  const blocks = new Map(
    [...sql.matchAll(/\('([a-z-]+)', \$html\$([\s\S]*?)\$html\$\)/g)].map(([, v, html]) => [
      v,
      html,
    ]),
  )
  assertEquals([...blocks.keys()], VARIANTS)
  for (const variant of VARIANTS) {
    assert(blocks.get(variant) === (await readPage(variant)), `${variant} differs from its file`)
  }
})
```

In `package.json`, find (line 21):

```
    "test:fn": "deno test --allow-env --allow-net --node-modules-dir=none supabase/functions/ || (echo 'No Deno tests found' && exit 0)",
```

replace with:

```
    "test:fn": "deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/ || (echo 'No Deno tests found' && exit 0)",
```

**Gate:**

```bash
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/render-invoice/
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/
pnpm exec prettier --check supabase/functions/render-invoice/templates.test.ts package.json
git diff --stat package.json
```

**Expect:** the first run ends `ok | 50 passed | 0 failed` (B73's 21 tests and these 29); the second also passes (it adds the `exchange-rate` tests); `All matched files use Prettier code style!`; `package.json | 2 +-` (one line changed). If `git diff --stat` shows more lines, `package.json` had a local change before this plan (step 0): stop and report instead of staging it. If a test fails, stop and report the failing test names and messages.

Note: from now on, `deno test` on `supabase/functions/render-invoice/` needs `--allow-read`; B73's gates without it fail on this file with a `NotCapable` (read permission) error.

### Step 9. Commit the render test (phase 2)

```bash
git add supabase/functions/render-invoice/templates.test.ts package.json
git commit
```

### Step 10. Look at the pages in real browsers

This step checks what a test cannot: how each style looks and prints. It needs the function running (B73 step 8 set `ASSETS_PUBLIC_URL` in `supabase/functions/.env`).

```bash
supabase functions serve --env-file supabase/functions/.env > /tmp/render-invoice-serve.log 2>&1 &
sleep 8
ANON=$(supabase status -o env | grep '^ANON_KEY=' | cut -d'"' -f2)
TOKEN=$(curl -s "http://127.0.0.1:54321/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"email":"admin@example.com","password":"admin-password-123"}' | python3 -c 'import sys,json; print(json.load(sys.stdin)["access_token"])')
mkdir -p /tmp/t3c-f79
for v in classic modern two-tone bold-header; do
  python3 -c 'import json,sys; v=sys.argv[1]; lines=[{"description":("Deep clean, kitchen and bathrooms " * (3 if i % 7 == 1 else 0)) + f"Visit {i + 1}","quantity":2,"unit_price":60+i} for i in range(40)]; print(json.dumps({"draft":{"issued_by_company_id":"b0000000-0000-0000-0000-000000000001","client_id":None,"bill_to_company_id":"b0000000-0000-0000-0000-000000000002","variant":v,"invoice_date":"2026-12-01","due_date":"2026-12-15","notes":"Gate code 1234.","lines":lines}}))' "$v" > /tmp/t3c-f79/body-$v.json
  curl -s "http://127.0.0.1:54321/functions/v1/render-invoice" -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON" -H "Content-Type: application/json" -d @/tmp/t3c-f79/body-$v.json | python3 -c 'import sys,json; h=json.load(sys.stdin)["html"]; v=sys.argv[1]; open(f"/tmp/t3c-f79/{v}.html","w").write(h); print(v, "<title>Invoice #</title>" in h, "{{" in h, h.count("<td class=\"desc\">"))' "$v"
done
curl -s "http://127.0.0.1:54321/functions/v1/render-invoice" -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"invoice_id":"f1000000-0000-0000-0000-000000000003"}' | python3 -c 'import sys,json; h=json.load(sys.stdin)["html"]; open("/tmp/t3c-f79/paid.html","w").write(h); print("TT-20261101-01" in h, "class=\"stamp\"" in h, "{{" in h)'
kill %1
```

**Expect:** four lines `classic True False 40`, `modern True False 40`, `two-tone True False 40`, `bold-header True False 40`, then `True True False` (the seeded paid invoice renders with the new classic page and its PAID stamp). If a request returns an error JSON instead, stop and report it with `/tmp/render-invoice-serve.log`.

Then open each file in `/tmp/t3c-f79/` in Chrome, Safari and Firefox, and open the print preview (A4, "Headers and footers" off). Check, and report anything that differs:

- Two-Tone and Bold Header: the band reaches the left, right and (in Chrome) top edges of page 1; Classic and Modern have white margins.
- The 40-line invoices take 3 pages; the Description, Qty, Rate, Amount header is at the top of pages 2 and 3; no row and not the totals block is cut across two pages.
- The colours print with "Background graphics" off (Chrome) or "Print backgrounds" off (Firefox, Safari).
- `paid.html` shows the PAID stamp and "Paid on November 10, 2026 by Bank transfer, reference EFT-0001." and no payment request.
- With no logo or font uploaded (the default after a reset), each page shows the company name in a system font and no broken-image icon.

### Step 11. Documentation

`docs/architecture/0018-Invoice-Templates.md` (as B73 step 11 left it): find

```
- A page refers to an asset as `{{assets_url}}/logo.png`. The code that renders the invoice fills `{{assets_url}}` with the location of the company's folder.
```

replace with:

```
- A page refers to an asset as `{{assets_url}}/logo.png`. The code that renders the invoice fills `{{assets_url}}` with the location of the company's folder. That works in an HTML attribute (`src`, `href`) but **not inside the `<style>` block**: the value is HTML-escaped (`/` becomes `&#x2F;`) and a browser does not decode entities in CSS. A page that loads a font therefore sets `<base href="{{assets_url}}/" />` in its `<head>` and names the file relatively in CSS, `url('Figtree-Variable.woff2')`, as the Tidy Team pages do.
```

In the same file, find

```
- The local Tidy Team pages are `supabase/seeds/invoice_templates/*.html`; the seed (`21_invoice_templates.sql`) copies them into the rows.
```

replace with:

```
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four styles (`tidy-team-<variant>.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when a copy differs from its file (T3C-F79).
```

`docs/architecture/0006-Local-Seed-Data.md`: find (line 31)

```
  9. `22_company_billing_details.sql`: each company's invoice email, GST rate, address and contact details: one company fully filled, two partly, one empty.
```

and add these two lines directly after it:

```
  10. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73).
  11. `24_invoice_template_styles.sql`: The Tidy Team's four invoice styles (`classic`, `modern`, `two-tone`, `bold-header`) from `supabase/seeds/invoice_templates/tidy-team-<variant>.html`; it gives the classic row, made by `21_invoice_templates.sql`, its new page (T3C-F79).
```

`AGENTS.md`: find (the two lines B73 step 11 left)

```
                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details,
                               23_invoices
```

replace with:

```
                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details,
                               23_invoices, 24_invoice_template_styles (The Tidy Team's four invoice styles, copied from
                               invoice_templates/tidy-team-<variant>.html)
```

**Gate:**

```bash
pnpm exec prettier --check docs/architecture/0018-Invoice-Templates.md docs/architecture/0006-Local-Seed-Data.md AGENTS.md
grep -c 'tidy-team-<variant>.html' docs/architecture/0018-Invoice-Templates.md docs/architecture/0006-Local-Seed-Data.md AGENTS.md
```

**Expect:** `All matched files use Prettier code style!`, then `docs/architecture/0018-Invoice-Templates.md:1`, `docs/architecture/0006-Local-Seed-Data.md:1`, `AGENTS.md:1`. If Prettier lists a file, run `pnpm exec prettier --write <that file>` and show the diff in your report.

### Step 12. Commit the docs (phase 3) and run the full gate

```bash
git add docs/architecture/0018-Invoice-Templates.md docs/architecture/0006-Local-Seed-Data.md AGENTS.md
git commit
pnpm test:all
```

**Expect:** the commit is created; `pnpm test:all` passes. `pnpm format:check` is not part of `test:all`; if you run it, `diamond-mip.html` is reported on `main` already (Facts 12) and is not this plan's file. If `pnpm test:db` fails only in `invoices.test.sql`, see step 6.

## Rollback

Everything is local seed data and files. Before merging: `git switch main && git branch -D feat/T3C-F79-Invoice-Templates-Seed && pnpm db:reset`. After a merge: revert the three commits in one new commit (`git revert --no-commit <phase 3> <phase 2> <phase 1> && git commit`), then `pnpm db:reset`. Seeds never run on a hosted project, so no hosted data changes either way.

## Conventional commits

Branch `feat/T3C-F79-Invoice-Templates-Seed`; PR title `feat(db): seed four invoice template styles for The Tidy Team`.

1. `feat(db): seed four Tidy Team invoice template styles`
   Files: `supabase/seeds/invoice_templates/tidy-team-{classic,modern,two-tone,bold-header}.html`, the deletion of `supabase/seeds/invoice_templates/tidy-team.html`, `supabase/seeds/24_invoice_template_styles.sql`, `supabase/seeds/21_invoice_templates.sql`, `supabase/config.jsonc`, `supabase/tests/database/invoice_templates_seed.test.sql`. The test is in the same commit because the old one fails as soon as The Tidy Team has four templates.
   Body: why (the Style picker needs four approved styles; the old page had no line table and no print rules). Footer `Refs: T3C-F79`.
2. `test(functions): render every seeded invoice style`
   Files: `supabase/functions/render-invoice/templates.test.ts`, `package.json`. Footer `Refs: T3C-F79`.
3. `docs(agents): record the invoice template styles seed`
   Files: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0006-Local-Seed-Data.md`, `AGENTS.md`. Footer `Refs: T3C-F79`.

Each ends with the `Co-Authored-By` line the session gives.
