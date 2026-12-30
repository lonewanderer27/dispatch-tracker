---
title: Job Status, Cancellation & Rescheduling
description: Tracking the job lifecycle stepper, cancelling jobs permanently, and rescheduling once.
sidebar:
  order: 3
---

## Status progress stepper

Open any job's **Show** page (`/cleaning-jobs/show/<id>`) to see the **Status progress** bar at the top, the **Hours** metric (showing `(orig. ...)` if extended, plus an **Extend** link for Admins/Super Admins when the job is **In Progress**), and the **Hour extensions** history card on the right. A normal job progresses through:

`Booked` → `Confirmed` → `In Progress` → `Done` → `Awaiting Payment` → _(optional `Partially Paid`)_ → `Fully Paid`

![Cleaning job Show page with lifecycle stepper](../../../assets/screenshots/11-cleaning-job-show-stepper.png)

### Hour extensions on In Progress jobs

When an **In Progress** job takes longer than planned, Admins and Super Admins can click **Extend** next to **Hours** (or click the job's hours on the [Cleaning Jobs list](/cleaning-jobs/jobs-list-and-filters/)) to add hours with a preset or custom reason. Every extension is logged newest-first in the **Hour extensions** card, alongside the original designated hours (`(orig. ...)`).

![Cleaning job Show page with hour extensions](../../../assets/screenshots/32-cleaning-job-show-extensions.png)

## Changing status

- **From the list:** Click the colored **Status** pill on a row and pick the new status from the popup.
- **From Edit:** Change the **Status** dropdown and click **Save**.

Changing a job to **Done** automatically triggers the [Post-Done Checks](/cleaning-jobs/recurring-jobs-and-post-done/) workflow.

## Cancelling a cleaning job

Only jobs in **Booked**, **Confirmed**, or **In Progress** can be cancelled. **Done** jobs cannot be cancelled (`Cancelled` is disabled in the status picker once a job is `Done`).

1. Choose **Cancelled** from the status popup on the list or in the **Edit** form.
2. In the **Cancel cleaning job?** modal, optionally enter a **Cancellation reason** (up to 500 characters).
3. Click **Cancel job**.

![Cancel cleaning job modal](../../../assets/screenshots/12-cancel-job-modal.png)

:::danger[Cancelled jobs are permanently locked]
Once cancelled:

- The job cannot be edited or deleted, and its status cannot be changed back.
- Cleaners, cleaning types, recurring settings, feedback, and invoices cannot be added or modified on the cancelled job.
- Cancelled jobs are excluded from cleaner capacity hours calculations.
  :::

![Cancelled cleaning job view](../../../assets/screenshots/13-cancelled-job-show.png)

## Rescheduling a cancelled job

A cancelled job can be rescheduled **once** into a brand-new **Booked** job:

1. Open the cancelled job (from the **Cleaning Jobs** list, **Show**, or **Edit** page) and click **Reschedule**.
2. Pick the **New date and time** (must be in the future; past dates/times are blocked).
3. Click **Reschedule**.

![Reschedule cleaning job modal](../../../assets/screenshots/14-reschedule-modal.png)

Dispatch Tracker creates the new **Booked** job with the same client, contact, property, cleaning types, hours, total rate, pets, and notes—and leaves **cleaners unassigned**—then opens the new job's **Edit** page so you can assign cleaners. On the original cancelled job, the button changes to **View rescheduled job**.
