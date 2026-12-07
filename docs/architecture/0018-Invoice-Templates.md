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
- The invoice email and the GST rate are not part of the template: they are the columns `invoice_email` and `gst_percent` of `company_billing_details` ([0020](0020-Company-Billing-Details.md)).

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
| `{{gst_percent}}`      | `company_billing_details.gst_percent`, for example `5`                                                                                                         |
| `{{gst_amount}}`       | the GST on the subtotal                                                                                                                                        |
| `{{total_due}}`        | the subtotal plus the GST                                                                                                                                      |
| `{{invoice_email}}`    | `company_billing_details.invoice_email`, where payment is sent                                                                                                 |
| `{{assets_url}}`       | the location of the company's asset folder, for example `{{assets_url}}/logo.png`                                                                              |

Nothing builds these values yet: generating the invoice number, pricing the lines and filling the template belong to the code that raises an invoice.

## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. The code that renders an invoice must check.

## Consequences

- The HTML is trusted Admin input. Whatever renders it (email, PDF) must sanitise or sandbox it.
- There is no editor or upload screen yet; Admins change `template` with SQL or the dashboard and load assets with the dashboard or Storage API.
- Editing `template` changes how every invoice that uses it renders. Drafts and versions are not built yet.
- The local Tidy Team page is `supabase/seeds/invoice_templates/tidy-team.html`; the seed (T3C-S32) copies it into the row.
