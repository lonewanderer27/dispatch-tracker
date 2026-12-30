-- Local development seed: invoice templates. NEVER run against a hosted project.

-- Reference data: starting invoice template row for The Tidy Team. `24_invoice_template_styles.sql`
-- replaces it with `invoice_templates/tidy-team-classic.html` and adds the Maids in Pink billed-to
-- template (`invoice_templates/tidy-team-to-maids-in-pink.html`).
-- Fixed ids keep open browser tabs and seeded invoices valid across `supabase db reset`.
-- Safe to run more than once.
insert into public.invoice_templates as t (id, company_id, template, draft, version)
select v.id::uuid, c.id, v.template, false, 1
from (values
  ('21000000-0000-0000-0000-000000000001', 'The Tidy Team', '<p>Placeholder replaced by 24_invoice_template_styles.sql</p>')
) as v(id, company_name, template)
join public.companies c on c.name = v.company_name
on conflict (company_id, company_billed_to_id, variant, version) do nothing;
