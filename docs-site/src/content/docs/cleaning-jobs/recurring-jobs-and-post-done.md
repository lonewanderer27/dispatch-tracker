---
title: Recurring Jobs & Post-Done Checks
description: Setting recurring cadences, duplicating the next clean, and using the Post-Done Checks modal.
sidebar:
  order: 4
---

## Setting up a recurring job

You can mark a job as recurring when creating it, editing it, or from the **Show** page by clicking **Set recurring** (or **Edit** next to the recurring badge).

- **Recurring:** Choose a cadence (such as `Weekly`, `Bi-weekly`, or `Monthly`). Leave blank for **One-Time**.
- **Effective from / Effective until:** Optional start and end dates defining when the recurring schedule applies.

## Duplicate recurring clean (scheduling the next job)

When a non-cancelled job has a recurring cadence, both the **Show** and **Edit** pages display a **Duplicate recurring clean** card:

- Dispatch Tracker suggests the next date and time based on the recurring cadence and the job's current schedule.
- Adjust the date/time if needed and submit to create the next **Booked** job linked to this one.
- Once scheduled, the card links directly to the newly created next job so you do not accidentally duplicate it twice.

## Post-Done Checks modal

Whenever an Admin or Super Admin marks a job **Done** (from either the **Cleaning Jobs** list status popup or the **Edit** page), the **Post-Done Checks** modal opens automatically:

![Post-Done Checks modal](../../../assets/screenshots/15-post-done-checks-modal.png)

1. **Generate invoice step:**
   - Shows if the job has no invoice yet, or warns if draft/sent invoices already exist for the job.
   - Click to queue invoice creation (or skip).
   - If the job is **One-Time**, choosing to generate an invoice navigates straight to `/invoices/create` prefilled with this job.
2. **Schedule next clean step** _(shown when the job has a recurring cadence and no next clean is scheduled yet)_:
   - Lets you confirm or adjust the next clean's date and time right away, or skip/dismiss.
   - If you queued an invoice in step 1, clicking the button after scheduling takes you directly to the prefilled **Create invoice** screen.
