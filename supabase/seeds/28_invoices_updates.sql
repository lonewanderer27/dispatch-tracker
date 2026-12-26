-- Local development seed: realistic invoice status history timestamps in invoices_updates.
-- NEVER run against a hosted project.
-- Needs 01_users.sql, 20_invoice_statuses.sql and 23_invoices.sql.
-- Safe to run more than once.

do $$
declare
  c_draft constant uuid := '20000000-0000-0000-0000-000000000001';
  c_sent  constant uuid := '20000000-0000-0000-0000-000000000002';
  c_paid  constant uuid := '20000000-0000-0000-0000-000000000003';
  c_void  constant uuid := '20000000-0000-0000-0000-000000000004';
  c_admin constant uuid := '11111111-1111-1111-1111-111111111111';
  v_inv   record;
begin
  for v_inv in
    select i.id, i.invoice_date, i.paid_on
      from public.invoices i
     where i.id::text like 'f1000000-%'
       and exists (
         select 1 from public.invoices_updates u
          where u.invoice_id = i.id
            and u.changed_by is null
       )
  loop
    update public.invoices_updates
       set changed_by = c_admin,
           created_at = case
             when new_status_id in (c_draft, c_sent, c_void)
               then v_inv.invoice_date::timestamp at time zone 'America/Edmonton'
             when new_status_id = c_paid
               then coalesce(v_inv.paid_on, v_inv.invoice_date)::timestamp at time zone 'America/Edmonton'
             else created_at
           end
     where invoice_id = v_inv.id
       and changed_by is null;
  end loop;
end;
$$;
