---
title: Cleaners & Capacity Hours
description: Managing cleaner rosters, company assignments, and capacity hour schedules.
sidebar:
  order: 2
---

## Cleaners list (`/cleaners`)

![Cleaners list](../../../assets/screenshots/24-cleaners-list.png)

- **Search & filter:** Search by cleaner name, or filter by **Company** (including **No company** to find unassigned cleaners). Both filters stay in the URL.
- **Companies column:** Displays a colored tag for each company the cleaner works for alongside its **Started** date (hover for the full timestamp in your Profile time zone). Admins can click the `×` on a tag to remove the cleaner from that company (with confirmation).
- **Hours column:** Shows the cleaner's active capacity hours for today (in your Profile time zone), or **Set hours** / **Not set**.

## Creating and editing cleaners

- **Create (`/cleaners/create`):** Enter **First name** _(required)_, optional **Middle name**, **Last name** _(required)_, add one or more **Companies** (with a **Started working at** date for each company, defaulting to today), and set initial **Capacity hours** (with **Effective from** and optional **Effective until**).
- **Edit (`/cleaners/edit/<id>`):** Update the cleaner's name, assigned companies and their **Started working at** dates, or capacity hours.

## Managing capacity hours (`Hours` modal)

Click the link in the **Hours** column on any cleaner row to open the **Capacity hours** modal:

![Capacity hours modal](../../../assets/screenshots/25-cleaner-hours-modal.png)

- Shows the cleaner's **Current capacity** and existing effective date periods.
- Enter new hours and choose an **Effective from** date (plus an optional **Effective until** date for temporary overrides, such as vacation or reduced availability).
- **How cleaner utilization is calculated:** A job's cleaning hours (including any extended hours) are divided evenly across all cleaners assigned to that job (`cleaning hours ÷ assigned cleaners`). If only one cleaner is assigned, that cleaner receives all of the job's hours.
- Cancelled cleaning jobs are automatically excluded when calculating cleaner utilization against capacity hours.
