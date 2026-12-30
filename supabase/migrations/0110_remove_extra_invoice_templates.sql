-- 0110_remove_extra_invoice_templates: remove unused, unlocked invoice templates other than
-- The Tidy Team's classic (general) and Maids in Pink (billed-to) templates.

delete from public.invoice_templates t
 where not t.locked
   and not exists (
     select 1 from public.invoices i where i.invoice_template_id = t.id
   )
   and not (
     t.company_id = 'b0000000-0000-0000-0000-000000000001'
     and t.variant = 'classic'
     and (
       t.company_billed_to_id is null
       or t.company_billed_to_id = 'b0000000-0000-0000-0000-000000000003'
     )
   );
