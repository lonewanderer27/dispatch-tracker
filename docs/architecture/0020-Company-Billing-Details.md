# 0020 Company billing details

- Ticket: T3C-B63
- Plan: `.claude/plans/T3C-B63-Company-Billing-Details.md`
- Date: 2026-12-07
- Status: accepted

## Decision

How a company is billed lives in its own table, `company_billing_details`, one row per company. `company_id` is the primary key and a foreign key to `companies.id` (`on delete cascade`), so the table cannot hold two rows for a company. How a company is reached (email, contact number, messenger link, WhatsApp) is on `companies` itself: it describes the company, not its billing.

| Table and column                                                                                  | Meaning                                                                                                                       | Required |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| `company_billing_details.name`                                                                    | optional legal/billing name (e.g. `The Tidy Team Cleaning Inc.`, shown below the company name via `{{company_billing_name}}`) | no       |
| `company_billing_details.invoice_email`                                                           | where payment is sent                                                                                                         | yes      |
| `company_billing_details.gst_percent`                                                             | the GST rate, 0 to 100                                                                                                        | yes      |
| `company_billing_details.address_line_1`, `city`, `province_state`, `postal_code`, `country_code` | the billing address, shaped like `properties`                                                                                 | yes      |
| `company_billing_details.address_line_2`                                                          | the second address line                                                                                                       | no       |
| `companies.email`                                                                                 | the general contact email, separate from `invoice_email`                                                                      | yes      |
| `companies.contact_no`, `companies.messenger_link`, `companies.whatsapp`                          | other ways to reach the company                                                                                               | no       |

- The database allows null in every column: the rows are created empty, and rows that exist cannot all be filled at once. The required rule is enforced by `save_company` (`0072`), which calls `save_company_billing_details` (`0071`), and by the Company form. When a column is set it is not blank. `country_code` is two uppercase letters, `gst_percent` is between 0 and 100 and `contact_no` is at most 50 characters. There are no email, URL or phone format checks.
- **Every company has exactly one row.** A trigger on `companies` (`companies_create_billing_details`) inserts an empty row for each new company, and migration `0068` created rows for the companies that existed. Code that reads billing details never handles a missing row.
- Access is the usual one: resource `company_billing_details` in `app_permissions`; Admin and Super Admin read and write, User reads.

## Why a separate table

- `contacts` and `properties` belong to a client (`client_id not null`). A company is not a client, so using them would mean a nullable `client_id` and a second owner column, which weakens their constraints.
- A company's billing details are one set per company, but they will keep growing (tax number, payment terms). A side table keeps `companies` small.
- `invoice_email` and `gst_percent` describe how a company bills, so they moved here from `companies` in `0069`. The contact details (`email`, `contact_no`, `messenger_link`, `whatsapp`) moved from this table to `companies` in `0070`, because they describe the company rather than its billing. The invoice template placeholders `{{invoice_email}}` and `{{gst_percent}}` are unchanged; whatever fills them reads these columns ([0018](0018-Invoice-Templates.md)).

## Consequences

- The row is created with the company, but its values are not: until someone fills `invoice_email` and `gst_percent`, an invoice for that company has none. The code that raises an invoice must handle null values.
- The Create and Edit Company pages show these fields. Both save through one RPC, `save_company` (migration `0072`), which writes the company, calls `save_company_billing_details` (`0071`) and, on Edit, `assign_subcontractor_company`. A plpgsql function is one transaction, so a refused step saves nothing.
- A contact with no contact method shows "No contact details" on the Companies and Cleaning Jobs lists.
- Migration `0069` is not safely reversible without a copy-back (see the plan's Rollback).
