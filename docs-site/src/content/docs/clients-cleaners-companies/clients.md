---
title: Clients, Contacts & Properties
description: Managing clients, preferred cleaners, contacts, property addresses, and invoicing Done jobs from a client.
sidebar:
  order: 1
---

## Clients list (`/clients`)

![Clients list](../../../assets/screenshots/22-clients-list.png)

- **Search & filter:** Search clients by name, filter by **Company**, and sort by **Name**, **Company**, or **Created**.
- **Row details:** Shows the client's company tag, contacts (with clickable phone, Messenger, and WhatsApp icons), property addresses (with Google Maps links), preferred cleaners, and the **Created** date (hover for the full timestamp in your Profile time zone).
- **Actions:** Click the client's name or **View** (eye) icon to open the read-only client profile (`/clients/show/<id>`), or (as an Admin) click **Edit** or **Create invoice** to select from that client's uninvoiced **Done** jobs and jump straight to `/invoices/create`.

## Viewing a client (`/clients/show/<id>`)

![View client page](../../../assets/screenshots/31-client-show.png)

Every role (`User`, `Admin`, and `Super Admin`) can open a client's read-only View page by clicking the client's name or **View** (eye) icon in **Clients**, or by clicking the client's name on **Cleaning Jobs** or on an **Invoice** Show page:

- **Client, Contacts & Properties:** Shows the client's **Company** tag, **Preferred cleaners**, **Created** date (hover for the full timestamp), all **Contacts** (with clickable phone, Messenger, and WhatsApp icons), and every **Property** with its Google Maps address link, **Property type**, **Square feet**, and **Parking** instructions.
- **Cleaning jobs:** Lists the client's cleaning jobs newest first (5 per page), each linking to its Job Show page, plus a **View in Cleaning Jobs** link pre-filtered to that client.
- **Invoices:** Lists invoices billed directly to the client newest first (5 per page, with voided invoices dimmed), each linking to its Invoice Show page, plus a **View in Invoices** link pre-filtered to that client.
- **Header actions (Admin / Super Admin):** Click **Create invoice** to bill the client's Done jobs, or **Edit** to update the client. These buttons are hidden for `User` accounts.

## Creating a client (`/clients/create`)

- Enter **Name** _(required)_, choose **Company** _(required)_, and optionally pick **Preferred cleaners** (filtered to cleaners who work for that company).
- Optionally tick **Add a contact now** and/or **Add a property now** to create the first contact and property alongside the client.

## Editing a client (`/clients/edit/<id>`)

![Edit client page with contacts and properties](../../../assets/screenshots/23-client-edit.png)

- **Client details:** Update **Name**, **Company**, or **Preferred cleaners** (the read-only **Created** date appears below). Note: changing the client's **Company** clears the **Preferred cleaners** selection so you can pick from the new company's cleaners.
- **Contacts section:** Pick an existing contact from the dropdown to update or delete it, or click **Add** to create another contact (`First name`, `Last name`, `Contact number`, `Messenger link`, `WhatsApp`).
- **Properties section:** Pick an existing property to update or delete it, or add a new property (`Property type`, optional `Square feet`, `Address line 1`, `Address line 2`, `City`, `Province / state`, `Postal code`, `Country code`, `Parking instructions`, and **Preview in Google Maps**).
- If you edit a contact or property and switch away without saving, Dispatch Tracker asks you to confirm before discarding your typed changes.
