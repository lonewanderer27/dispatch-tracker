---
title: Companies, Billing Details & Subcontractors
description: Switching the default company, setting billing details and GST, and configuring subcontractor relationships.
sidebar:
  order: 3
---

## Companies list (`/companies`)

![Companies list](../../../assets/screenshots/26-companies-list.png)

- **Default company:** Admins and Super Admins can pick the **Default company** in the dropdown above the table. New invoices fall back to this company as the issuer when the signed-in user does not have a company set on their profile.
- **Columns:** Displays company **Name** (in its color pill), **Default** badge, **Subcontractor** (`Yes` / `No`), **Works for**, **Sub-contractors**, **Email**, **Invoice** email, **Address** (Google Maps link), **Contact** methods, and **GST** percentage.

## Creating and editing a company (`/companies/create`, `/companies/edit/<id>`)

![Edit company form](../../../assets/screenshots/27-company-edit.png)

- **Identity:** **Name** _(required)_ and **Color** _(required)_ for the company pill across the app.
- **Subcontractor relationships:**
  - **Works for companies:** Select parent companies this company subcontracts for.
  - **Sub-contractors:** Select subcontractor companies that work for this company.
  - **Important rule:** A company with **Sub-contractors** cannot work for another company, and a company that **Works for** another company cannot have subcontractors—when one field has selections, the other hides automatically.
- **Contact methods:** **Email**, **Contact number**, **Messenger link**, **WhatsApp**.
- **Billing details:** **Billing name**, **Invoice email**, **GST percent**, **Address line 1**, **Address line 2**, **City**, **Province or state**, **Postal code**, and **Country code**. These appear on issued invoices when the company is selected as **Issued by** or **Bill to**.
