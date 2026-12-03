-- Local development seed: companies. NEVER run against a hosted project.

-- Reference data: the companies we operate under, each with its pill colour (0029_color_motifs.sql).
-- Safe to run more than once: a re-run resets the colours, invoice emails and GST rates to these values.
-- Fixed ids: each company's invoice template assets in Storage are in a folder named by its id.
-- Invoice emails and GST rates are INVENTED for local development (T3C-S32), not Finance's values. The emails use
-- the reserved .example domain so they cannot reach a real inbox. Replace them when Finance supplies the real ones.
insert into public.companies (id, name, color_motif, invoice_email, gst_percent) values
  ('b0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'red', 'accounts@tidyteam.example', 10),
  ('b0000000-0000-0000-0000-000000000002', 'Total Home Care', 'cyan', 'accounts@totalhomecare.example', 10),
  ('b0000000-0000-0000-0000-000000000003', 'Maids in Pink', 'magenta', 'accounts@maidsinpink.example', 10),
  ('b0000000-0000-0000-0000-000000000004', 'Diamond MIP', 'blue', 'accounts@diamondmip.example', 10)
on conflict (name) do update
  set color_motif = excluded.color_motif,
      invoice_email = excluded.invoice_email,
      gst_percent = excluded.gst_percent;
