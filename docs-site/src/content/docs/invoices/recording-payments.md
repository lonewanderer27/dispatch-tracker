---
title: Recording & Managing Payments
description: Recording full or partial payments, checking payment history, and unmarking paid invoices.
sidebar:
  order: 3
---

## Recording a payment (`Mark paid`)

On any **Sent** or **Partially Paid** invoice (from the **Invoices** list or the **Show** page), click **Mark paid** (dollar icon):

![Record payment modal](../../../assets/screenshots/20-mark-paid-modal.png)

1. Review the summary card at the top: **Invoice total**, **Paid so far**, and **Remaining balance**.
2. Choose **Full payment** or **Partial payment**:
   - **Full payment:** Settles the entire remaining balance and changes the invoice status to **Paid**.
   - **Partial payment:** Enter a custom CAD amount or click a quick button (**25%**, **50%**, **75%** of the invoice total). If the payment leaves a balance above `$0.00`, the invoice status becomes **Partially Paid**; if it covers the full remaining balance, the status becomes **Paid**.
3. Fill in **Paid on** (date), and optionally **Method** (`Bank transfer`, `Cheque`, `Cash`, `Card`, `Other`), **Reference**, and **Note**.
4. Submit to record the payment.

## Payment history

On `/invoices/show/<id>` (for any non-draft invoice), the **Payments** section lists every recorded payment with its date, method, reference, note, and amount.

![Invoice payment history section](../../../assets/screenshots/21-invoice-payments-history.png)

## How invoice payments appear on Cleaning Jobs

The **Payment Status** column on the **Cleaning Jobs** list updates automatically based on the job's active (non-void) invoice:

| Cleaning Jobs badge  | Meaning                                                       |
| -------------------- | ------------------------------------------------------------- |
| **No Invoice**       | The job has no active invoice yet                             |
| **Draft Invoice**    | Linked to a **Draft** invoice                                 |
| **Awaiting Payment** | Linked to a **Sent** invoice with `$0` paid                   |
| **X% Downpayment**   | Linked to a **Partially Paid** (or Sent with partial) invoice |
| **Fully Paid**       | Linked to a **Paid** invoice                                  |

## Unmarking a paid invoice

If a **Paid** invoice was marked paid by mistake or needs to be voided:

1. Click **Unmark paid** on the invoice row or **Show** page.
2. Confirm the prompt: **It goes back to Sent and all recorded payments for this invoice will be cleared.**
3. The invoice returns to **Sent** status and all payment records on it are removed.
