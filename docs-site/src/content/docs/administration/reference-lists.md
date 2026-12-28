---
title: Reference Lists & Workflow Setup
description: Configuring cleaning types, statuses, recurring types, property areas, and checklist items.
sidebar:
  order: 1
---

Admins and Super Admins configure the shared options used across Cleaning Jobs and Properties from these sidebar screens. Users with the `User` role can view them read-only.

| Screen                | Route                | What you configure                           | Special features                                |
| --------------------- | -------------------- | -------------------------------------------- | ----------------------------------------------- |
| **Cleaning types**    | `/cleaning-types`    | Service categories (e.g. Standard, Move-Out) | Name + pill **Color**                           |
| **Cleaning statuses** | `/cleaning-statuses` | Job workflow stages                          | Name + pill **Color** + drag-and-drop row order |
| **Recurring types**   | `/recurring-types`   | Cadence options (e.g. Weekly, Bi-weekly)     | Name + pill **Color** + drag-and-drop row order |
| **Areas**             | `/areas`             | Room/area names and descriptions             | Search by name or description                   |
| **Items**             | `/items`             | Cleaning item names and descriptions         | Search by name or description                   |

## Reordering statuses and recurring types

On **Cleaning statuses** and **Recurring types**, Admins can click **Reorder**, drag rows to change `sort_order`, and click **Save**. That order controls how options appear in dropdowns across the Cleaning Jobs screens.

![Cleaning statuses in Reorder mode](../../../assets/screenshots/28-cleaning-statuses.png)

:::caution[Keep core job statuses intact]
Built-in job workflows (`Booked`, `Confirmed`, `In Progress`, `Done`, `Cancelled`) drive the **Status progress** stepper, **Post-Done Checks**, **Invoice** eligibility, and **Reschedule** rules. Avoid renaming or deleting those core statuses.
:::
