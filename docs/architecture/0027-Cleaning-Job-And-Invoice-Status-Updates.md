# 0027 Status updates (`cleaning_job_updates`, `invoices_updates`), `Partially Paid` status, and lifecycle stepper

- Ticket: T3C-B120 (backend), T3C-F121 (frontend)
- Plan: `.agents/plans/T3C-B120-F121-Cleaning-Job-Status-History-Stepper.md`
- Date: 2026-12-26
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0022 Invoices](0022-Invoices.md), [0026 Invoice payments](0026-Invoice-Payments.md)

## Decision

- **`cleaning_job_updates` (`0099`):** Repurposed from unused freeform `description` notes to trigger-maintained cleaning job status history (`id`, `cleaning_job_id`, `old_status_id`, `new_status_id`, `changed_by`, `created_at`). `cleaning_jobs_record_initial_status` and `cleaning_jobs_record_status_change` call `record_cleaning_job_status_change()` (`SECURITY DEFINER`) while direct client writes are revoked.
- **`invoices_updates` & `Partially Paid` (`0100`):** Added `'Partially Paid'` (`20000000-0000-0000-0000-000000000005`) to `public.invoice_statuses` and created trigger-maintained `public.invoices_updates` (`id`, `invoice_id`, `old_status_id`, `new_status_id`, `changed_by`, `created_at`). `payments_sync_invoice_paid_amount` transitions `Sent -> Partially Paid` on partial payment, returns `Partially Paid -> Sent` when all partial payments are deleted, and transitions to `Paid` when cumulative payments reach `total`.
- **Shared `StatusStepper` (`src/shared/status-stepper/`):** Visualizes `Booked`, `Confirmed`, `In Progress`, `Done`, `Awaiting Payment`, optional `Partially Paid` (when active or reached prior to `Paid`), and `Fully Paid` with transition dates at the top of `CleaningJobShow` and `InvoiceShow`.
