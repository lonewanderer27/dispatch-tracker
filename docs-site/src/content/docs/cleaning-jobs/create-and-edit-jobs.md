---
title: Creating & Editing Jobs
description: Booking jobs for existing or brand-new clients, assigning cleaners, and editing jobs safely.
sidebar:
  order: 2
---

## Creating a cleaning job

Click **Create** on the Cleaning Jobs list (or go to `/cleaning-jobs/create`). The **Save** button stays disabled until every required field is filled and your time zone has finished loading.

![Create cleaning job form](../../../assets/screenshots/09-cleaning-job-create.png)

### 1. When and what

- **Date and time** _(required)_: Pick the date and time in 15-minute steps (entered in your Profile time zone).
- **Company** _(required)_: Choose which company this booking belongs to. Changing **Company** clears the selected client, contact, property, and assigned cleaners.
- **Cleaning type** _(required)_: Select one or more cleaning types.
- **Recurring** _(optional)_: Pick a recurring cadence or leave empty for **One-Time**. When a cadence is chosen, you can set **Effective from** and **Effective until** dates.

### 2. Client, Contact, and Property

- **Existing client:** Pick **Client**, then choose a **Contact** and **Property** belonging to that client.
  - Need a new contact for an existing client? Open the **Contact** dropdown and choose **New contact** at the bottom of the list.
  - Need a new property for an existing client? Open the **Property** dropdown and choose **New property**.
- **Brand-new client:** Type the client's name in the **Client** search box. When no match appears, click **Enroll new client** to fill in the client, contact, and property fields inline on the same form.
  - On a new property, **Property type**, **Address line 1**, **City**, **Province / state**, **Postal code**, and 2-letter **Country code** (e.g. `CA`) are required (**Square feet** `1` to `1,000,000`, **Address line 2**, and **Parking instructions** are optional). Use **Preview in Google Maps** to verify the address before saving.

### 3. Job details & Cleaners

- **Hours** _(required, whole hours `1` to `24`)_ and **Total rate (CAD)** _(required)_. **Hours** represents the job's total cleaning hours, which are split evenly across the cleaners assigned to the job when computing cleaner utilization (or credited in full if only one cleaner is assigned). **Total rate (CAD)** is the flat total rate for the entire job (not an hourly rate).
- **Pets** _(optional)_ and **Notes** _(optional)_.
- **Assign cleaners** _(optional)_: Lists cleaners who work for the chosen company. Client-preferred cleaners are marked with a star (`★`). Each cleaner's utilization bar reflects their split share of booked cleaning hours for that week.

## Editing a cleaning job

Click the **Edit** (pencil) button on an active job to open `/cleaning-jobs/edit/<id>`.

![Edit cleaning job form](../../../assets/screenshots/10-cleaning-job-edit.png)

- **Company** and **Client** are locked on an existing job (a job stays with its original client and company).
- You can update the schedule, **Status**, cleaning types, recurring cadence/dates, contact, property, **Hours** (editable only while **Booked** or **Confirmed**; locked once **In Progress**, **Done**, or **Cancelled**, displaying any extended total while keeping the original designated hours), total rate (flat job rate), pets, notes, and cleaners.
- **Extending hours while In Progress:** On the [Cleaning Jobs list](/cleaning-jobs/jobs-list-and-filters/) or View Cleaning Job page, Admins and Super Admins can click **Extend** / the hours of an **In Progress** job to record an hour extension with a preset or custom reason. Once extended, cleaner utilization and dashboard capacity views use the latest extended hours, while duplicating or rescheduling a job copies its original designated hours.
- **Cleaners who left the company:** Any cleaner previously assigned to the job who no longer works for the company stays on the job as a locked tag and cannot be removed in the picker.
- **Cancelled jobs:** Cancelled jobs show a warning banner and disable all form fields and **Save**.

![Extend cleaning job hours modal](../../../assets/screenshots/33-extend-hours-modal.png)

:::caution[Simultaneous edits]
If someone else changed the job's status or details while you had the page open, saving refuses to overwrite their change and shows an error asking you to refresh and try again.
:::
