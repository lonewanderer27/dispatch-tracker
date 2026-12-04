-- 0054_company_invoice_details: the email address and GST rate a company invoices with.

-- Existing companies have no values yet (Finance supplies them, T3C-S32), so both columns are nullable.
-- A NULL passes the checks. The existing companies policies (has_permission ... 'update') decide who may
-- change them: Admin and Super Admin, not User.
alter table public.companies
  add column invoice_email text
    constraint companies_invoice_email_not_blank
    check (char_length(trim(invoice_email)) > 0),
  add column gst_percent numeric(5, 2)
    constraint companies_gst_percent_range
    check (gst_percent between 0 and 100);
