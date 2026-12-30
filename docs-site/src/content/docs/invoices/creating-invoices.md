---
title: Creating Invoices
description: Generating invoices from single or multiple Done jobs, syncing line items, and issuing vs saving drafts.
sidebar:
  order: 1
---

Invoices can only link to **Done** cleaning jobs. Totals, subtotal, and GST are calculated on the server and shown in the live preview on the right side of the form.

![Create invoice form with live preview](../../../assets/screenshots/17-invoice-create-preview.png)

## Ways to start an invoice

1. **Single job (Cleaning Jobs list or Show page):** Click the **Create invoice** icon/button on any **Done** job.
2. **Multiple jobs at once (Cleaning Jobs list):**
   - Tick the checkboxes next to two or more **Done** jobs from the **same company**.
   - Click **Create invoice** in the selection banner at the top of the table.
   - Jobs that are not **Done**, belong to a different company, or are already on a non-draft (`Sent`, `Partially Paid`, `Paid`) invoice have disabled checkboxes with a tooltip explaining why.
3. **From a Client:** Click the **Create invoice** icon on a client row in **Clients** (or **Create invoice** on their [View page](/clients-cleaners-companies/clients/)) to pick from that client's uninvoiced **Done** jobs (or start a blank invoice for that client if none exist).
4. **From the Invoices list:** Click **Create** (`/invoices/create`).

:::note[Existing invoice check]
If a selected job is already linked to a **Draft** invoice, Dispatch Tracker shows an **Existing invoices** warning modal offering to view/edit the existing draft or void/replace it with the new invoice.
:::

## Filling out the invoice form

- **Issued by:** Defaults to your assigned company on your User profile, or the **Default company** configured on **Companies**. Shows the issuer's billing name, address, invoice email, contact number, and GST rate.
- **Bill to:** Choose **Client** or **Company** (used when billing a parent company for subcontracted work). A company cannot bill itself.
- **Cleaning jobs:** Add or remove linked **Done** jobs, then click **Sync items from selected jobs** to populate line items automatically (`Service date`, `Customer`, `Qty` / `Hours`, `Rate` initialized from each job's **Total rate** flat price, `Service address`, `Description`). On the invoice itself, the line column and total calculation stay labeled **Rate**—adjust it to an hourly rate when invoicing a partner company by **Hours**.
- **Style:** Shown when multiple template styles are available for the selected bill-to type. When a company-specific template exists for the billed company, it is selected automatically. Each template sets the default **Columns** behavior (`Qty` for client invoices, `Hours` for billed-to company invoices like Maids in Pink), which you can adjust in the **Items** header (`Qty`, `Hours`, or `Qty & Hours`).
- **Invoice date**, **Due date**, and **Tip (optional)**.
- **Line items:** Click **Add item** to add custom lines or edit existing ones.
- **Notes** and **Terms and conditions**.

## Save as draft vs Save (issue)

- **Save as draft:** Saves the invoice in **Draft** status so you can keep editing it later. It cannot be printed or emailed as final yet.
- **Save:** Saves the invoice, marks it **Sent** (it can no longer be edited), and opens your browser's **Print / Save as PDF** dialog immediately.
