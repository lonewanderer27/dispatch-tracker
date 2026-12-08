-- 0069_move_invoice_details_to_billing_details: invoice_email and gst_percent now live in
-- company_billing_details (T3C-B63). Existing values are copied, then the columns on companies are dropped.

-- Stop before touching data if a company has no billing row (0068 and its trigger make sure none lacks one).
do $$
begin
  if exists (
    select 1 from public.companies c
    where not exists (select 1 from public.company_billing_details b where b.company_id = c.id)
  ) then
    raise exception 'a company has no company_billing_details row';
  end if;
end;
$$;

update public.company_billing_details b
set invoice_email = c.invoice_email,
    gst_percent   = c.gst_percent
from public.companies c
where c.id = b.company_id;

-- Dropping a column drops its check constraint (companies_invoice_email_not_blank, companies_gst_percent_range).
alter table public.companies
  drop column invoice_email,
  drop column gst_percent;
