---
title: Viewing, Printing & Voiding Invoices
description: Filtering the Invoices list, printing or saving PDFs, and permanently voiding Draft or Sent invoices.
sidebar:
  order: 2
---

## Finding invoices (`/invoices`)

![Invoices list with Show voided enabled](../../../assets/screenshots/18-invoices-list.png)

Use the toolbar above the **Invoices** table:

- **Search box:** Search by invoice number, billed-to name, or linked job client name (press **Enter** to apply; clear the box to reset).
- **Status:** Multi-select filter (`Draft`, `Sent`, `Partially Paid`, `Paid`, `Void`).
- **Bill From:** Filter by issuing company.
- **Billed To:** Filter by billed company or client.
- **Show voided:** Off by default. Turn this switch on to view voided invoices (shown dimmed in the table).

## Viewing and printing (`/invoices/show/<id>`)

![Invoice Show page with rendered preview](../../../assets/screenshots/19-invoice-show.png)

Open any invoice via the **View** (eye) button or by clicking an invoice link on a Cleaning Job:

- The **Status progress** bar at the top shows linked cleaning job dates alongside the invoice and payment milestones.
- Click **Print / Save as PDF** in the top-right to open the rendered invoice in the print dialog.
  - **Note:** **Print / Save as PDF** is disabled while an invoice is still in **Draft**. Issue the invoice first by opening **Edit** and clicking **Save**.
- When an invoice has more than 5 linked cleaning jobs, click **Show all N jobs** to expand the full list.

## Editing and voiding

- **Edit (pencil icon):** Available only on **Draft** invoices. Once an invoice is **Sent**, it is locked against editing.
- **Void (stop icon):** Available on **Draft** and **Sent** invoices.
  - Voiding is **permanent**—invoices are never deleted and invoice numbers are never reused.
  - Enter an optional **Reason** (up to 500 characters) and click **Void invoice**.
  - To void a **Paid** invoice, you must first click **Unmark paid** (see [Recording & Managing Payments](/invoices/recording-payments/)).
