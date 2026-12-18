# 0022 Invoices

- Ticket: T3C-B73
- Plan: `.claude/plans/T3C-B73-Invoices-Backend.md`
- Date: 2026-12-09
- Status: accepted

## Decision

An invoice is issued **by a company** (`issued_by_company_id`, The Tidy Team by default in the app) and billed to **a client or a company** (exactly one of `client_id` and `bill_to_company_id`, check constraint `invoices_bill_to_one`). An invoice can cover zero, one or many cleaning jobs via the `invoice_cleaning_jobs` join table (`invoices.cleaning_job_id` was removed in migration `0079`). What it charges for is its **lines** in `invoice_lines` (description, quantity, unit price). Its totals (`subtotal`, `gst_percent`, `gst_amount`, `total`) are computed **in the database** by `price_invoice_lines` from the lines and the issuing company's GST rate ([0020](0020-Company-Billing-Details.md)), and stored on the invoice when it is saved, so a later change of rate does not change an issued invoice. The browser never sends a total. An invoice also carries optional `notes` and `terms_and_conditions` text, printed by the template ([0018](0018-Invoice-Templates.md)); the form starts a new invoice with the Tidy Team's default note and terms (`DEFAULT_INVOICE_NOTES`, `DEFAULT_INVOICE_TERMS`), editable before saving, and the template prints the same defaults when an invoice has none. The View page shows both the stored notes and terms, with those defaults when an invoice has neither.

All changes go through functions (security invoker, so `has_permission` and RLS still decide):

| Function                                                             | What it does                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `save_invoice(...)`                                                  | Creates a draft (number `PREFIX-YYYYMMDD-NN`) or replaces a draft's dates, notes, terms and conditions, lines and optional `cleaning_job_ids`; compare-and-set on `updated_at`                                                                                                                     |
| `issue_invoice(id)`                                                  | Draft to Sent; locks the template row used ([0018](0018-Invoice-Templates.md))                                                                                                                                                                                                                     |
| `void_invoice(id, expected_status, reason)`                          | Draft or Sent to Void, with an optional reason                                                                                                                                                                                                                                                     |
| `mark_invoice_paid(id, expected_status, paid_on, method, reference)` | Sent to Paid                                                                                                                                                                                                                                                                                       |
| `unmark_invoice_paid(id, expected_status)`                           | Paid back to Sent, clearing the payment details                                                                                                                                                                                                                                                    |
| `get_invoices(...)`                                                  | One page of the list: search (number, bill-to name or a linked job's client), status, issuer and bill-to filters, sort (incl. issuer), page; voided invoices hidden unless asked. Each row also carries the issuer and billed company colours and its linked cleaning jobs, oldest first (T3C-F81) |
| `get_invoices_for_cleaning_jobs(...)`                                | Non-void (or all) invoices linked to any of the given cleaning job IDs, deduplicated per invoice                                                                                                                                                                                                   |
| `price_invoice_lines(lines, company)`                                | The one place that prices lines; also used by the preview                                                                                                                                                                                                                                          |

Status moves (trigger `invoices_check_status_move`): Draft to Sent, Draft to Void, Sent to Paid, Sent to Void, Paid to Sent. Void is final. A Paid invoice cannot be voided: unmark it first. Only a Draft can be edited (`invoices_block_sent_edits`); the status, payment details, void reason and `updated_at` can change on any invoice. **An invoice is never deleted**, by any role (`invoices_block_deletes`); void it instead. Payment is columns on the invoice (`paid_on`, `payment_method`, `payment_reference`), not a table: there are no partial payments. The check constraint `invoices_paid_matches_status` ties the Paid status to `paid_on`.

Error codes follow [0019](0019-Compare-And-Set-Updates.md): `42501` no permission, `40001` the invoice changed (or is gone, or is not a draft), `22023` invalid input (no lines, no GST rate, a bad paid date, a wrong status for the action).

A template's style is `invoice_templates.variant` ([0018](0018-Invoice-Templates.md)). The edge function `render-invoice` fills a template for the live preview (`{ draft }`, priced by `price_invoice_lines`) and for a saved invoice (`{ invoice_id }`, as issued) and returns `{ html }`. The browser shows the HTML in a sandboxed iframe and prints it ("Save as PDF"); no PDF is made on a server.

A **Done** cleaning job offers **Invoice** in place of Edit on the Cleaning Jobs list and Show page, Cleaning Jobs supports multi-select bulk invoicing on Done jobs within the same company, and the Clients list offers **Create invoice** for a client's Done jobs (for users who may create invoices). Each entry point runs the shared existing-invoice checker (`src/shared/invoice-check/`) against `get_invoices_for_cleaning_jobs`: if no active (non-Void) invoice exists, it navigates to `/invoices/create`; if matching invoices exist, a modal lists them. When all matches are **Draft**, the modal warns that continuing creates a single invoice for the selected cleaning job(s) and discards (voids) the existing draft(s) atomically in `save_invoice` (`p_replace_draft_invoice_ids`) once saved; when any match is already **Sent** or **Paid**, the modal blocks creation until the user removes those job(s) from the selection or voids the sent invoice first. The link carries the issuing company, the billed client, line item(s), the job ID(s) (`jobs`), and any draft IDs to supersede (`replaceDrafts`) in the URL (`src/shared/invoice-prefill/`). Create and Edit (`InvoiceForm`) allow editing linked `cleaning_job_ids`, `save_invoice` stores them in `invoice_cleaning_jobs`, and `InvoiceShow` displays them as links. A client-billed rendered page prints the address and contact of the linked job when present, else the client's most recent job ([0018](0018-Invoice-Templates.md)).

## Why

- A client or a subcontractor company can be billed, and a job is not needed.
- Totals computed once, in one function, mean the preview and the saved invoice cannot disagree, and a client cannot change an amount.
- Void instead of delete keeps the numbering and the record.
- Mustache sections give templates a real line table without a parser of our own.

## Consequences

- Locally `render-invoice` rewrites `http://kong:8000` to `http://127.0.0.1:54321` for `{{assets_url}}`; set `ASSETS_PUBLIC_URL` in `supabase/functions/.env` only when serving Storage from a non-default origin.
- `invoices.data` (the old JSON answers) is no longer used by new code.
- Invoice numbers are unique across companies; companies whose names give the same initials share a counter for a day.
- A template used by a sent invoice is locked; to change a look, add a new version of that variant.
