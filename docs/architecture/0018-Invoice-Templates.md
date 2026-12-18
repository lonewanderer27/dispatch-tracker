# 0018 Invoice templates

- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function), T3C-B82/F83 (company icons and missing-logo check), and T3C-B85/S86/F87 (billed-to templates and redesigned defaults)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`, `.claude/plans/T3C-B82-F83-Company-Icon.md`, `.claude/plans/T3C-B85-S86-F87-Billed-To-Templates.md`
- Date: 2026-12-04, updated 2026-12-18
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
- A page refers to an asset as `{{assets_url}}/logo.png`. The code that renders the invoice fills `{{assets_url}}` with the location of the company's folder. That works in an HTML attribute (`src`, `href`) but **not inside the `<style>` block**: the value is HTML-escaped (`/` becomes `&#x2F;`) and a browser does not decode entities in CSS. A page that loads a font therefore sets `<base href="{{assets_url}}/" />` in its `<head>` and names the file relatively in CSS, `url('Figtree-Variable.woff2')`, as the Tidy Team pages do.
- The bucket is public: anyone with a file's URL can read it, so nothing secret goes in it. Writing and listing through the API still need the permissions below. It is 5 MiB per file, and allows PNG, JPEG, WebP, GIF, WOFF and WOFF2. SVG is not allowed because it can carry scripts.
- Assets follow the table's permissions (`app_permissions`, resource `invoice_templates`): Admin and Super Admin add, change and delete; User reads; anon gets nothing through the API.
- **A template has a style, its `variant`, and an optional `company_billed_to_id`** (`classic`, `modern`, `two-tone`, `bold-header`; any non-blank text is allowed, default `classic`; `company_billed_to_id` is nullable and cannot equal `company_id`). A company has one row per `(company_id, company_billed_to_id, variant, version)` (`UNIQUE NULLS NOT DISTINCT`), and a row is a `draft` (default true) until it is approved. When `bill_to_company_id` is set and a non-draft template exists with `company_billed_to_id = bill_to_company_id`, both the Style picker and `render-invoice` prefer it over the `company_billed_to_id is null` default for that variant; an invoice keeps the row it used. `locked` (default false) is set by `issue_invoice` once an invoice is sent with the row, so it is final. Assets are shared by all variants and versions of a company: one asset folder per company.
- **Lock rules, enforced by the database for every role:** a draft cannot be locked (check constraint `invoice_templates_locked_not_draft`), and a locked row cannot be updated, unlocked or deleted (trigger `invoice_templates_block_locked`, SQLSTATE `23001`). To change a locked template, add a new version.
- **The current template** of a company, optional billed company, and variant is its latest non-draft version, locked or not: the row with `company_billed_to_id = $2` (if any), else `company_billed_to_id is null`, with the highest `version` where `draft = false`. A draft is never used for an invoice.
- The invoice email and the GST rate are not part of the template: they are the columns `invoice_email` and `gst_percent` of `company_billing_details` ([0020](0020-Company-Billing-Details.md)).

## Placeholders

The template is [Mustache](https://mustache.github.io/mustache.5.html) text, filled by the edge function `render-invoice` ([0022](0022-Invoices.md)) with the `mustache` package. `{{name}}` is replaced by an HTML-escaped value. `{{{name}}}` and `{{&name}}` print a value unescaped and are **not allowed**: the function refuses a template that has one. Money values are passed already formatted (for example `$239.00`, in CAD) and dates already written out (for example `December 1, 2026`). The Tidy Team templates in `supabase/seeds/invoice_templates/` are the reference.

| Placeholder                                                          | Meaning                                                                                                               |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `{{company_name}}`                                                   | the issuing company's name (`companies.name`)                                                                         |
| `{{company_address}}`                                                | its billing address on one line (`company_billing_details`)                                                           |
| `{{invoice_number}}`                                                 | for example `TT-20261201-01`: company prefix, date, then an incrementing number; empty for a draft                    |
| `{{invoice_title}}`                                                  | the invoice number, or `Invoice #` for a draft with no number yet: use it in the page `<title>`                       |
| `{{date_today}}`                                                     | the invoice date                                                                                                      |
| `{{due_date}}`                                                       | the due date, empty when there is none                                                                                |
| `{{client_full_name}}`                                               | who is billed: the client's name or the company's name                                                                |
| `{{bill_to_address}}`                                                | older name of `billing_address`                                                                                       |
| `{{subtotal}}`, `{{gst_percent}}`, `{{gst_amount}}`, `{{total_due}}` | the amounts the database computed (`price_invoice_lines`); `gst_percent` is for example `5`                           |
| `{{invoice_email}}`                                                  | `company_billing_details.invoice_email`, where payment is sent                                                        |
| `{{company_contact_no}}`                                             | the issuing company's contact number (`companies.contact_no`), empty when not set                                     |
| `{{billing_name}}`                                                   | the billed party's name (same as `client_full_name`): the client's or the company's                                   |
| `{{billing_address}}`                                                | the billed party's address on one line (same as `bill_to_address`); see below                                         |
| `{{billing_email}}`                                                  | a billed company's invoice email (`company_billing_details.invoice_email`); empty for a client                        |
| `{{billing_contact_no}}`                                             | the billed contact number; see below, empty when none                                                                 |
| `{{assets_url}}`                                                     | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                                     |
| `{{#has_logo}} … {{/has_logo}}`                                      | shown only when `invoice-assets/<company id>/logo.png` exists in Storage (`{{^has_logo}}` otherwise)                  |
| `{{#lines}} … {{/lines}}`                                            | repeats for each invoice line, with `{{position}}`, `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
| `{{#notes}} … {{/notes}}`                                            | shown only when the invoice has notes; `{{notes}}` is the text                                                        |
| `{{#terms_and_conditions}} … {{/terms_and_conditions}}`              | shown when the invoice has terms; `{{terms_and_conditions}}` is the text                                              |
| `{{#voided}} … {{/voided}}`                                          | shown only when the invoice is void                                                                                   |

The Tidy Team Classic and Maids in Pink billed-to templates show the invoice number under the `INVOICE` title, with `Invoice #: Assigned on save` in a draft preview until the number exists. There is no paid placeholder: whether an invoice is Paid, Sent or Draft never changes the printed invoice (no stamp, no "Paid on" line, and the Terms and Conditions block still shows). Only void changes it, through `{{#voided}}`. The payment date, method and reference stay on the invoice record and are not given to the template.

The Tidy Team pages print a default note when the invoice has no notes: a closing line and the company's business and licence numbers (`{{^notes}}`). An invoice's own notes replace it. The form prefills the same wording in Notes on a new invoice (`DEFAULT_INVOICE_NOTES`), so it can be edited before saving; the template fallback covers invoices saved with no notes.

The Tidy Team pages also print a Terms and Conditions block (`{{#terms_and_conditions}}`, class `terms_and_conditions`). An invoice's own terms replace the default sentence "Please make the payment by the due date.", which the form prefills on a new invoice (`DEFAULT_INVOICE_TERMS`). The block is hidden on a void invoice. It does not print the issuer's invoice email; that email still appears in the issuer details block, through `{{invoice_email}}`.

The `billing_*` placeholders are the same for a company or a client, so one template bills either. A billed company gives its billing address, invoice email and `companies.contact_no`. A billed client gives the property address and the contact's number (`contacts.contact_no`) of a cleaning job: the invoice's own job when it has one, else the client's most recent job (latest `schedule`). A client has no email, so `billing_email` is empty. With no job, the address and contact number are empty. Wrap every optional line in a section (`{{#billing_email}}<p>{{billing_email}}</p>{{/billing_email}}`) so an empty value leaves no gap. The older `client_full_name`, `bill_to_address` and `invoice_email` (the issuer's payment email) keep working.

Older pages (the other companies' seeded templates) also use `{{line_items}}` (the lines as multi-line text, one `description: amount` per line), `{{property_address}}` and `{{service_date}}`. The function still fills `line_items`; the other two are empty, because an invoice is no longer tied to one cleaning job.

## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. `render-invoice` checks `invoice-assets/<company id>/` for `logo.png` through the Storage API and sets `has_logo` accordingly (falling back to `false` if absent or if Storage errors), so templates wrap `<img class="logo" src="{{assets_url}}/logo.png" alt="" />` in `{{#has_logo}}` and render cleanly with no broken image or 404 request when a company has no icon.

Locally, `supabase/config.jsonc` seeds `invoice-assets` from `supabase/seeds/invoice_assets/<company id>/` on `supabase start` and `supabase db reset --yes` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP is intentionally left without `logo.png`), and `render-invoice` maps the container-internal `http://kong:8000` `SUPABASE_URL` to `http://127.0.0.1:54321` when `ASSETS_PUBLIC_URL` is unset.

## Consequences

- The HTML is trusted Admin input. Whatever renders it must sandbox it, and never with `allow-scripts`: the app shows it in an `iframe` with `sandbox="allow-modals"`, and prints it from a hidden `iframe` with `sandbox="allow-modals allow-same-origin"` (T3C-F75). Without `allow-same-origin` the browser refuses the app's `contentWindow.print()` call (SecurityError); without `allow-scripts` nothing in the page runs, so the two flags together cannot reach the app.
- There is no editor or upload screen yet; Admins change `template` with SQL or the dashboard and load assets with the dashboard or Storage API.
- Editing `template` changes how every invoice that uses it renders. Locking (when an invoice is sent) stops that for sent invoices; add a new version instead.
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four general styles (`tidy-team-<variant>.html`, with `classic` matching `TTC - Invoice.pdf`) and its Maids in Pink billed-to template (`tidy-team-to-maids-in-pink.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when any copy in seed 21 or seed 24 differs from its file (T3C-F79, T3C-F83, T3C-S86).
