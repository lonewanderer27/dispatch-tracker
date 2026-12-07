-- Local development seed: company billing details. NEVER run against a hosted project.
-- Needs 02_companies.sql: inserting a company creates its empty billing row (0068), so this file fills
-- rows that already exist. Safe to run more than once: a re-run resets these values.
-- Invoice emails and GST rates are INVENTED for local development (T3C-S32), not Finance's values. The emails use
-- the reserved .example domain so they cannot reach a real inbox. Replace them when Finance supplies the real ones.
insert into public.company_billing_details (company_id, invoice_email, gst_percent) values
  ('b0000000-0000-0000-0000-000000000001', 'accounts@tidyteam.example', 10),
  ('b0000000-0000-0000-0000-000000000002', 'accounts@totalhomecare.example', 10),
  ('b0000000-0000-0000-0000-000000000003', 'accounts@maidsinpink.example', 10),
  ('b0000000-0000-0000-0000-000000000004', 'accounts@diamondmip.example', 10)
on conflict (company_id) do update
  set invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent;
