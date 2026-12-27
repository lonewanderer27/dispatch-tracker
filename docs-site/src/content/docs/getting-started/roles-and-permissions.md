---
title: Roles & Permissions
description: What User, Admin, and Super Admin accounts can view and change across Dispatch Tracker.
sidebar:
  order: 2
---

Every account is assigned one of three roles. Your role controls which buttons and pages appear in the app and what changes the database allows.

| Capability                                                                             | User | Admin | Super Admin |
| -------------------------------------------------------------------------------------- | ---- | ----- | ----------- |
| View Dashboard, Cleaning Jobs, Invoices, Clients, Cleaners, Companies, Reference lists | Yes  | Yes   | Yes         |
| Edit own Profile (time zone & theme)                                                   | Yes  | Yes   | Yes         |
| Create, edit, and delete Clients, Contacts, Properties, Cleaners, Companies            | No   | Yes   | Yes         |
| Create and edit Cleaning Jobs, assign cleaners, change job status, reschedule          | No   | Yes   | Yes         |
| Add and edit job feedback                                                              | No   | Yes   | Yes         |
| Create, edit, issue (`Save`), record payments, unmark paid, and void Invoices          | No   | Yes   | Yes         |
| Edit Reference Lists (Cleaning types, Statuses, Recurring types, Areas, Items)         | No   | Yes   | Yes         |
| Open **Users** page and assign roles or companies                                      | No   | No    | Yes         |

## What a `User` sees vs an `Admin`

If you have the **User** role:

- Action buttons like **Create**, **Edit**, **Delete**, **Add feedback**, **Create invoice**, **Mark paid**, **Void**, and **Reschedule** are hidden.
- Inline table controls on the Cleaning Jobs list (changing status, cleaners, or cleaning types by clicking cells) are disabled; you see read-only colored tags instead.
- Navigating directly to `/cleaning-jobs/create`, `/cleaning-jobs/edit/...`, `/invoices/create`, `/invoices/edit/...`, or `/users` redirects you back to the list or Dashboard.

![Read-only view for User role](../../../assets/screenshots/04-user-readonly-jobs.png)
