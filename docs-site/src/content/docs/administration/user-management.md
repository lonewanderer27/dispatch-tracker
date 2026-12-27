---
title: User Management (Super Admin)
description: Assigning roles and companies to registered users from the Users page.
sidebar:
  order: 2
---

Only accounts with the **Super Admin** role can see **Users** (`/users`) in the sidebar.

![Users list for Super Admin](../../../assets/screenshots/29-users-list.png)

## Reviewing new sign-ups

When someone registers and confirms their email, they appear in the **Users** table with a **`No role`** badge and cannot view any pages until you assign them a role.

## Editing a user (`/users/edit/<id>`)

![Edit user role and company](../../../assets/screenshots/30-user-edit.png)

Click the **Edit** (pencil) button on a user row to set:

- **Display name** _(optional, max 100 characters)_: Shown in the top-right header and welcome greeting.
- **Role** _(required)_: Choose **User**, **Admin**, or **Super Admin** (see [Roles & Permissions](/getting-started/roles-and-permissions/)).
  - **Rule:** You cannot change your own role (`Role` is disabled when editing your own user record).
- **Company** _(optional)_: Assign the user's primary company. When this user creates an invoice, **Issued by** defaults to their assigned company.
