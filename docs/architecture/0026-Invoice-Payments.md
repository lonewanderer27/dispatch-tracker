# 0026 Invoice payments (partial and full payments)

- Ticket: T3C-B116 (backend), T3C-F117 (invoices UI), T3C-F118 (cleaning jobs payment status column), T3C-F119 (cleaning jobs payment status filter)
- Plans: `.agents/plans/T3C-B116-Payments-Table.md`, `.agents/plans/T3C-F117-Invoice-Payments.md`, `.agents/plans/T3C-F118-Cleaning-Jobs-Payment-Status.md`, `.agents/plans/T3C-F119-Cleaning-Jobs-Filter-By-Payment-Status.md`
- Date: 2026-12-22
- Status: implemented
- Extends: [0022 Invoices](0022-Invoices.md)

## Decision

Payments are stored in `public.payments` (`id`, `invoice_id`, `amount`, `paid_on`, `payment_method`, `payment_reference`, `note`, `created_at`), supporting both partial payments and full settlement against an invoice. `payment_method` and `payment_reference` were moved off `public.invoices` onto `public.payments`, while `invoices.paid_amount` and `invoices.paid_on` remain synchronized on `public.invoices`.

- `invoices.paid_amount` is materialized on `public.invoices` by `payments_sync_invoice_paid_amount` and protected from direct edits (`invoices_protect_paid_amount` via `pg_trigger_depth()`), so list and detail queries read `paid_amount` in O(1) without scanning or summing `payments`.
- Covering/partial indexes (`invoice_cleaning_jobs_cleaning_job_id_idx` with `include (invoice_id)` and `invoices_active_payment_idx`) allow `get_cleaning_jobs` to resolve job payment statuses via Index-Only Scans on the current page only (and skip payment-status work on unpaged rows unless `p_sort_by = 'payment_status'`).
- A partial payment leaves the invoice in `Sent` status (`20000000-0000-0000-0000-000000000002`) with `invoices.paid_on = null`.
- Once cumulative `payments.amount` equals `invoices.total` (either via `record_invoice_payment` or `mark_invoice_paid`), the invoice transitions to `Paid` (`20000000-0000-0000-0000-000000000003`) and sets `invoices.paid_on`.
- `get_invoice_payments(p_invoice_id)` returns all payments for an invoice in chronological order (`paid_on asc, created_at asc, id asc`).
- `delete_invoice_payment(p_payment_id)` removes a single payment (returning a `Paid` invoice to `Sent` first); `unmark_invoice_paid` returns `Paid` to `Sent` and deletes all payments for that invoice; `void_invoice` refuses to void a `Sent` invoice that has recorded payments.
- `get_invoices` and `get_invoices_for_cleaning_jobs` return `paid_amount` alongside `total`.
- `get_cleaning_jobs` computes each job's `payment_status` (`no_invoice`, `draft`, `awaiting_payment`, `partial`, `paid`), `payment_percent`, and linked active invoice summary (`payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, `payment_paid_amount`), ignoring `Void` invoices and supporting both sorting by `payment_status` and filtering by `p_payment_statuses`.
