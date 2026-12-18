-- 0082_invoice_templates_billed_to: allow an invoice template to target a specific billed company
-- (T3C-B85), e.g. The Tidy Team billing Maids in Pink, while keeping company_billed_to_id null for
-- the issuing company's general/client templates.

alter table public.invoice_templates
  add column company_billed_to_id uuid references public.companies (id);

alter table public.invoice_templates
  add constraint invoice_templates_billed_to_not_issuer
    check (company_billed_to_id is distinct from company_id);

alter table public.invoice_templates
  drop constraint invoice_templates_company_id_variant_version_key;

alter table public.invoice_templates
  add constraint invoice_templates_company_billed_to_variant_version_key
    unique nulls not distinct (company_id, company_billed_to_id, variant, version);

create index invoice_templates_company_billed_to_id_idx
  on public.invoice_templates (company_billed_to_id);

-- Enforce billed-company match when a template specifies company_billed_to_id.
create or replace function public.invoices_check_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_template_company   uuid;
  v_template_billed_to uuid;
  v_template_draft     boolean;
begin
  if tg_op = 'INSERT'
     or new.issued_by_company_id is distinct from old.issued_by_company_id
     or new.invoice_template_id is distinct from old.invoice_template_id
     or new.bill_to_company_id is distinct from old.bill_to_company_id
     or new.client_id is distinct from old.client_id then
    select company_id, company_billed_to_id, draft
      into v_template_company, v_template_billed_to, v_template_draft
      from public.invoice_templates
     where id = new.invoice_template_id;
    if v_template_company is not null and v_template_company <> new.issued_by_company_id then
      raise exception 'invoice template % does not belong to the issuing company %', new.invoice_template_id, new.issued_by_company_id
        using errcode = 'check_violation';
    end if;
    if (tg_op = 'INSERT' or new.invoice_template_id is distinct from old.invoice_template_id) and v_template_draft then
      raise exception 'invoice template % is a draft and cannot be used for an invoice', new.invoice_template_id
        using errcode = 'check_violation';
    end if;
    if v_template_billed_to is not null
       and new.bill_to_company_id is distinct from v_template_billed_to then
      raise exception 'invoice template % is for billed company %', new.invoice_template_id, v_template_billed_to
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;
