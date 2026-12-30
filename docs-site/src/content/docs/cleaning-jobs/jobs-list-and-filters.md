---
title: Cleaning Jobs List & Filters
description: Filtering, searching, sorting, reordering columns, inline edits, and invoicing Done jobs.
sidebar:
  order: 1
---

The **Cleaning Jobs** list (`/cleaning-jobs`) is the main dispatch workspace.

![Cleaning Jobs list with filter panel open](../../../assets/screenshots/07-cleaning-jobs-list.png)

## Date range and filter panel

At the top of the list:

- **Quick date ranges:** Choose **All**, **Next month**, **This week**, **This month**, **Last 3 months**, **Last 6 months**, or **Custom range**. Choosing **Custom range** opens the filter panel and focuses the date picker.
- **Show filters:** Opens multi-select filters for **Cleaner**, **Company**, **Status**, **Client**, **Cleaning type**, **Recurring**, **Payment status** (`No Invoice`, `Draft Invoice`, `Awaiting Payment`, `Downpayment`, `Fully Paid`), **Rating** (`5` down to `0` stars), and **Feedback search**.
- **Active filter chips:** Every active filter appears as a removable tag below the bar. Click the `×` on a chip to remove one filter, or click **Clear filters** when no jobs match.

:::tip[Shareable filtered links]
All filters, search text, sorting, current page, and page size (`10`, `25`, or `50`) are stored in the URL. Bookmark or share the URL to reopen the exact same view.
:::

## Inline editing & shortcuts on the table

- **Reorder columns:** Drag any column header (except **Actions**, which stays pinned on the right) to reorder the table. Your column order is saved in your browser.
- **Sort columns:** Click **Status**, **Scheduled Date**, **Client Name**, **Cleaning Type**, **Recurring**, **Rating**, **Hours**, **Total Rate (CAD)** (flat total rate for the job, not hourly), or **Payment Status** headers to sort.
- **Inline edits (Admin / Super Admin):** On non-cancelled jobs, click the **Assignee** cell to assign or unassign cleaners, the **Status** pill to change status, or the **Cleaning Type** pills to update service types.
- **Hours & extending In Progress jobs:** The **Hours** column shows each job's effective hours (with `(orig. ...)` underneath if extended). For **In Progress** jobs, Admins and Super Admins can click the hours value to open the **Extend hours** modal, pick a quick suggestion (`+0.5 hrs` to `+4 hrs`) or enter custom hours (`0.25` to `24`), choose a preset or **Custom** reason, and view the job's extension history.
- **Client name:** Opens the client's read-only [View page](/clients-cleaners-companies/clients/) (`/clients/show/<id>`).
- **Address:** Clicking a property address opens it in Google Maps in a new tab.
- **Contact icons:** Phone, Messenger, or WhatsApp icons open or dial directly.
- **Notes (`Read more`):** Long job notes truncate with a **Read more** link that opens the full notes modal.
- **Payment Status pill:** Links directly to the job's active invoice (with tooltip showing invoice number and amount paid/total).

## Selecting Done jobs to invoice together

Admins can tick the checkboxes next to multiple **Done** jobs belonging to the **same company** to create one combined invoice from the banner above the table.

![Multi-select Done jobs banner](../../../assets/screenshots/08-cleaning-jobs-multi-select.png)

## Actions column

- **Eye icon (`Show`):** Opens the read-only [Job Details](/cleaning-jobs/job-status-and-lifecycle/) page.
- **Pencil icon (`Edit`):** Opens [Edit cleaning job](/cleaning-jobs/create-and-edit-jobs/) for active (`Booked`, `Confirmed`, `In Progress`) jobs.
- **Document icon (`Create invoice` / `View invoice`):** On **Done** jobs, starts a new invoice or opens the existing sent/paid invoice in a new tab.
- **Calendar icon (`Reschedule` / `View rescheduled job`):** On **Cancelled** jobs, reschedules once or jumps to the replacement job.
