-- pgTAP: dashboard indexes and all 14 dashboard RPCs (T3C-B131).
-- Verifies anon denial, authenticated access (User + Admin), validation errors, and exact math.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- Test identities: Alice (User), Carol (Admin)
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'dash-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'dash-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-0000000000aa';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-0000000000cc';

-- 1-14: anon is denied execute on every dashboard RPC
set local role anon;
select throws_ok($$select * from public.get_dashboard_kpis('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_kpis');
select throws_ok($$select * from public.get_dashboard_worklists()$$, '42501', null, 'anon denied get_dashboard_worklists');
select throws_ok($$select * from public.get_dashboard_jobs_week_by_status()$$, '42501', null, 'anon denied get_dashboard_jobs_week_by_status');
select throws_ok($$select * from public.get_dashboard_booked_hours_vs_capacity()$$, '42501', null, 'anon denied get_dashboard_booked_hours_vs_capacity');
select throws_ok($$select * from public.get_dashboard_cleaner_utilization('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_cleaner_utilization');
select throws_ok($$select * from public.get_dashboard_jobs_by_cleaning_type('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_jobs_by_cleaning_type');
select throws_ok($$select * from public.get_dashboard_recurring_vs_one_off('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_recurring_vs_one_off');
select throws_ok($$select * from public.get_dashboard_cancellations_by_month('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_cancellations_by_month');
select throws_ok($$select * from public.get_dashboard_invoiced_vs_collected('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_invoiced_vs_collected');
select throws_ok($$select * from public.get_dashboard_receivables_aging()$$, '42501', null, 'anon denied get_dashboard_receivables_aging');
select throws_ok($$select * from public.get_dashboard_revenue_by_company('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_revenue_by_company');
select throws_ok($$select * from public.get_dashboard_days_to_pay_and_invoice('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_days_to_pay_and_invoice');
select throws_ok($$select * from public.get_dashboard_payment_method_mix('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_payment_method_mix');
select throws_ok($$select * from public.get_dashboard_lost_vs_saved_revenue('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_lost_vs_saved_revenue');
reset role;

-- 19-21: validation errors (null dates, inverted range, bad time zone)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-0000000000aa', true);

select throws_ok($$select * from public.get_dashboard_kpis(null, '2026-12-31')$$, '22004', null, 'null start date raises 22004');
select throws_ok($$select * from public.get_dashboard_kpis('2026-12-31', '2026-12-01')$$, '22023', null, 'inverted range raises 22023');
select throws_ok($$select * from public.get_dashboard_worklists('Mars/Olympus', 5)$$, '22023', null, 'invalid tz raises 22023');

-- 22-23: User role can call KPIs and aging without error
select lives_ok($$select * from public.get_dashboard_kpis('2026-12-01', '2026-12-31', 'America/Edmonton')$$, 'User can read dashboard KPIs');
select is((select count(*)::bigint from public.get_dashboard_receivables_aging('America/Edmonton')), 5::bigint, 'aging always returns 5 buckets');
reset role;

-- Controlled fixture inside an isolated future window (2032-05) so existing seeds cannot skew math.
do $$
declare
  v_comp_a      constant uuid := 'b0000000-0000-0000-0000-000000000001';
  v_prop_type   uuid;
  v_type_1      uuid;
  v_type_2      uuid;
  v_tpl         uuid;
  v_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  v_done        constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled   constant uuid := '10000000-0000-0000-0000-000000000005';
  v_draft       constant uuid := '20000000-0000-0000-0000-000000000001';
  v_sent        constant uuid := '20000000-0000-0000-0000-000000000002';
  v_paid        constant uuid := '20000000-0000-0000-0000-000000000003';
  v_void        constant uuid := '20000000-0000-0000-0000-000000000004';
  v_cl_new      constant uuid := 'd9000000-0000-0000-0000-000000000001';
  v_cl_ret      constant uuid := 'd9000000-0000-0000-0000-000000000002';
  v_prop_new    constant uuid := 'e9000000-0000-0000-0000-000000000001';
  v_prop_ret    constant uuid := 'e9000000-0000-0000-0000-000000000002';
  v_cleaner     constant uuid := 'c9000000-0000-0000-0000-000000000001';
  v_job_done    constant uuid := 'e9100000-0000-0000-0000-000000000001';
  v_job_multi   constant uuid := 'e9100000-0000-0000-0000-000000000002';
  v_job_canc    constant uuid := 'e9100000-0000-0000-0000-000000000003';
  v_job_resch   constant uuid := 'e9100000-0000-0000-0000-000000000004';
  v_inv_sent    constant uuid := 'f9000000-0000-0000-0000-000000000001';
  v_inv_part    constant uuid := 'f9000000-0000-0000-0000-000000000002';
  v_inv_draft   constant uuid := 'f9000000-0000-0000-0000-000000000003';
  v_inv_void    constant uuid := 'f9000000-0000-0000-0000-000000000004';
begin
  select id into v_prop_type from public.property_types order by id limit 1;
  select id into v_type_1 from public.cleaning_types order by name limit 1;
  select id into v_type_2 from public.cleaning_types order by name offset 1 limit 1;
  select id into v_tpl from public.invoice_templates order by id limit 1;

  insert into public.clients (id, company_id, name, created_at) values
    (v_cl_new, v_comp_a, 'Fixture New May2032', '2032-05-05T18:00:00Z'),
    (v_cl_ret, v_comp_a, 'Fixture Ret Jan2032', '2032-01-10T18:00:00Z');

  insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
    (v_prop_new, v_cl_new, v_prop_type, '10 May St', 'Edmonton', 'AB', 'T5J0A1', 'CA'),
    (v_prop_ret, v_cl_ret, v_prop_type, '20 Jan St', 'Edmonton', 'AB', 'T5J0A1', 'CA');

  insert into public.cleaners (id, first_name, last_name) values (v_cleaner, 'Zed', 'DashTest');
  -- 10 hrs/wk over May 1..31 (31 days -> 31 * 10 / 7 = 44.29 capacity hrs); assign 50 hrs (> 100%)
  insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
    (v_cleaner, 10, daterange('2032-05-01', '2032-05-31', '[]'));

  insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, hours, cleaners_needed, total_rate) values
    (v_job_done,  v_cl_new, v_prop_new, v_booked, '2032-05-10T16:00:00Z', 30, 1, 200.00),
    (v_job_multi, v_cl_ret, v_prop_ret, v_booked, '2032-05-12T16:00:00Z', 20, 1, 300.00),
    (v_job_resch, v_cl_ret, v_prop_ret, v_booked, '2032-05-20T16:00:00Z', 5,  1, 150.00),
    (v_job_canc,  v_cl_ret, v_prop_ret, v_booked, '2032-05-15T16:00:00Z', 8,  1, 150.00);

  insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
    (v_cleaner, v_job_done),
    (v_cleaner, v_job_multi),
    (v_cleaner, v_job_canc); -- cancelled job must be excluded from cleaner utilization

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
    (v_job_done, v_type_1),
    (v_job_multi, v_type_1),
    (v_job_multi, v_type_2), -- splits $300 evenly -> $150 each
    (v_job_resch, v_type_1),
    (v_job_canc, v_type_1);  -- cancelled excluded

  update public.cleaning_jobs set cleaning_status_id = v_done where id = v_job_done;
  update public.cleaning_jobs set cleaning_status_id = v_done where id = v_job_multi;
  update public.cleaning_job_updates
     set created_at = '2032-05-10T20:00:00Z'
   where cleaning_job_id = v_job_done and new_status_id = v_done;

  update public.cleaning_jobs
     set cleaning_status_id = v_cancelled,
         cancellation_reason = 'Weather'
   where id = v_job_canc;
  perform set_config('app.rescheduling_job_id', v_job_canc::text, true);
  update public.cleaning_jobs
     set rescheduled_to_job_id = v_job_resch
   where id = v_job_canc;
  perform set_config('app.rescheduling_job_id', '', true);
  update public.cleaning_job_updates
     set created_at = '2032-05-14T18:00:00Z'
   where cleaning_job_id = v_job_canc and new_status_id = v_cancelled;

  insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number, invoice_date, due_date, gst_percent, subtotal, gst_amount, total) values
    (v_inv_sent,  v_comp_a, v_cl_new, v_tpl, 'DASH-2032-01', '2032-05-12', '2032-05-26', 10, 200.00, 20.00, 220.00),
    (v_inv_part,  v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-02', '2032-05-15', '2032-05-29', 10, 300.00, 30.00, 330.00),
    (v_inv_draft, v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-03', '2032-05-16', '2032-05-30', 10, 999.00, 99.90, 1098.90),
    (v_inv_void,  v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-04', '2032-05-17', '2032-05-31', 10, 888.00, 88.80, 976.80);

  insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id) values
    (v_inv_sent, v_job_done);

  update public.invoices set invoice_status_id = v_sent where id = v_inv_sent;
  update public.invoices_updates
     set created_at = '2032-05-12T20:00:00Z'
   where invoice_id = v_inv_sent and new_status_id = v_sent;

  update public.invoices set invoice_status_id = v_sent where id = v_inv_part;
  update public.invoices set invoice_status_id = v_sent where id = v_inv_void;
  update public.invoices set invoice_status_id = v_void where id = v_inv_void;

  insert into public.payments (invoice_id, amount, paid_on, payment_method) values
    (v_inv_part, 100.00, '2032-05-18', 'E-transfer');
  update public.invoices set invoice_status_id = v_paid, paid_on = '2032-05-16' where id = v_inv_sent;
  update public.invoices_updates
     set created_at = '2032-05-16T20:00:00Z'
   where invoice_id = v_inv_sent and new_status_id = v_paid;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-0000000000cc', true);

-- 24-27: KPIs (invoiced excludes Draft/Void, cash counts payments, new_clients counts May 2032)
select is(
  (select invoiced_revenue from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  500.00,
  'invoiced_revenue sums subtotal (200 + 300) and excludes Draft and Void'
);
select is(
  (select prev_from from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  '2032-04-01'::date,
  'prev_from shifts full-month window back to April 2032'
);
select is(
  (select cash_collected from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  100.00,
  'cash_collected sums payments in period'
);
select is(
  (select new_clients from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  1::bigint,
  'new_clients counts clients created in May 2032'
);

-- 28-30: Cleaner utilization uncapped > 100%, excludes Cancelled job
select is(
  (select booked_hours from public.get_dashboard_cleaner_utilization('2032-05-01', '2032-05-31', 'America/Edmonton')
    where cleaner_id = 'c9000000-0000-0000-0000-000000000001'),
  50::numeric,
  'cleaner utilization excludes cancelled job (30 + 20 = 50 hrs)'
);
select cmp_ok(
  (select utilization_percent from public.get_dashboard_cleaner_utilization('2032-05-01', '2032-05-31', 'America/Edmonton')
    where cleaner_id = 'c9000000-0000-0000-0000-000000000001'),
  '>',
  100::numeric,
  'cleaner utilization is uncapped above 100%'
);

-- 31-35: Multi-type split, recurring vs one-off, cancellations, lost vs saved, invoiced vs collected
select is(
  (select count(*) from public.get_dashboard_jobs_by_cleaning_type('2032-05-01', '2032-05-31', 'America/Edmonton')),
  2::bigint,
  'jobs by cleaning type buckets active jobs across the two types'
);
select is(
  (select job_count from public.get_dashboard_recurring_vs_one_off('2032-05-01', '2032-05-31', 'America/Edmonton')
    where category = 'One-off'),
  3::bigint,
  'recurring vs one-off excludes cancelled job and counts 3 one-off jobs'
);
select is(
  (select rescheduled_count || ',' || cancellation_rate from public.get_dashboard_cancellations_by_month('2032-05-01', '2032-05-31', 'America/Edmonton')),
  '1,25.0',
  'cancellations_by_month counts 1 rescheduled cancellation over 4 total jobs (25.0%)'
);
select is(
  (select saved_revenue from public.get_dashboard_lost_vs_saved_revenue('2032-05-01', '2032-05-31', 'America/Edmonton')),
  150.00,
  'lost_vs_saved_revenue counts rescheduled job total_rate as saved'
);
select is(
  (select invoiced_amount || ',' || collected_amount from public.get_dashboard_invoiced_vs_collected('2032-05-01', '2032-05-31')),
  '500.00,100.00',
  'invoiced_vs_collected returns 500 invoiced and 100 collected for May 2032'
);

-- 36-41: Company, new clients, new vs returning, days to pay/invoice, payment method mix
select is(
  (select revenue from public.get_dashboard_revenue_by_company('2032-05-01', '2032-05-31') where company_name = 'Direct clients'),
  500.00,
  'revenue_by_company groups client invoices under Direct clients'
);
select is(
  (select avg_days_to_pay || ',' || avg_days_to_invoice from public.get_dashboard_days_to_pay_and_invoice('2032-05-01', '2032-05-31', 'America/Edmonton')),
  '4.0,2.0',
  'days_to_pay_and_invoice computes exact 4.0 days to pay and 2.0 days to invoice'
);
select is(
  (select amount from public.get_dashboard_payment_method_mix('2032-05-01', '2032-05-31') where payment_method = 'E-transfer'),
  100.00,
  'payment_method_mix groups May 2032 payment under E-transfer'
);

-- 42-46: Smoke checks on week-by-status, 14-day hours vs capacity, funnel, worklists, and indexes
select is((select count(*)::bigint from public.get_dashboard_jobs_week_by_status('America/Edmonton')), 35::bigint, '7 days x 5 statuses = 35 rows');
select is((select count(*)::bigint from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')), 14::bigint, 'next 14 days returns 14 rows');
select lives_ok($$select * from public.get_dashboard_worklists('America/Edmonton', 5)$$, 'worklists executes cleanly');
select is(
  (select count(*)::bigint from pg_indexes where schemaname = 'public' and indexname in (
    'cleaning_jobs_active_schedule_idx', 'cleaning_jobs_cancelled_unrescheduled_idx',
    'cleaning_jobs_cancelled_schedule_idx', 'invoices_billed_date_idx',
    'invoices_open_receivables_idx', 'payments_paid_on_idx',
    'cleaning_job_updates_status_created_idx', 'invoices_updates_status_created_idx'
  )),
  8::bigint,
  'all 8 dashboard performance indexes exist'
);

-- 47-48: Multi-cleaner split in get_dashboard_cleaner_utilization and no cleaners_needed multiplier in booked_hours_vs_capacity
reset role;
do $$
declare
  v_cleaner_2 constant uuid := 'c9000000-0000-0000-0000-000000000002';
  v_cleaner_3 constant uuid := 'c9000000-0000-0000-0000-000000000003';
  v_job_split constant uuid := 'e9100000-0000-0000-0000-000000000005';
  v_job_cap   constant uuid := 'e9100000-0000-0000-0000-000000000006';
  v_today     date := (now() at time zone 'America/Edmonton')::date;
  v_target    date := v_today + 2;
  v_before    numeric;
  v_after     numeric;
begin
  insert into public.cleaners (id, first_name, last_name) values
    (v_cleaner_2, 'Amy', 'SplitTest'),
    (v_cleaner_3, 'Bob', 'SplitTest');
  insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
    (v_cleaner_2, 35, daterange('2033-05-01', '2033-05-31', '[]'));

  insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, hours, cleaners_needed, total_rate) values
    (v_job_split, 'd9000000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '2033-05-10T16:00:00Z', 7, 3, 245.00);
  insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
    (v_cleaner_2, v_job_split),
    (v_cleaner_3, v_job_split);

  -- Measure booked_hours delta for a job with hours=6, cleaners_needed=3 in the next 14 days
  select booked_hours into v_before
    from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')
   where day = v_target;

  insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, hours, cleaners_needed, total_rate) values
    (v_job_cap, 'd9000000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', (v_target::timestamp + time '10:00') at time zone 'America/Edmonton', 6, 3, 210.00);

  select booked_hours into v_after
    from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')
   where day = v_target;

  perform set_config('app.test_cap_delta', (v_after - v_before)::text, true);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-0000000000cc', true);

select is(
  (select booked_hours
     from public.get_dashboard_cleaner_utilization('2033-05-01', '2033-05-31', 'America/Edmonton')
    where cleaner_id = 'c9000000-0000-0000-0000-000000000002'),
  3.5::numeric,
  'get_dashboard_cleaner_utilization splits 7h job across 2 assigned cleaners (3.5h)'
);
select is(
  current_setting('app.test_cap_delta')::numeric,
  6::numeric,
  'get_dashboard_booked_hours_vs_capacity adds 6h (not 6 * cleaners_needed = 18h)'
);

select * from finish();
rollback;
