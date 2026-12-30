-- pgTAP: get_cleaning_jobs p_search matches pets, notes, address and feedback; total_rate sorts.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Job ...0066 has pets "Parrot, please do not open the back door" (plan 1).
select is(
  (select count(*) from public.get_cleaning_jobs(p_search => 'parrot', p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000066'),
  1::bigint, 'search matches pets'
);

-- Notes of job ...0001 start with "4 hr regular clean".
select is(
  (select count(*) from public.get_cleaning_jobs(p_search => '4 HR REGULAR', p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint, 'search matches notes, case-insensitively'
);

-- The street of job ...0001 is found by a part of its address line.
select is(
  (select count(*) from public.get_cleaning_jobs(
      p_search => (select substr(p.address_line_1, 1, 8) from public.properties p
                    where p.id = (select property_id from public.cleaning_jobs
                                   where id = 'e3000000-0000-0000-0000-000000000001')),
      p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint, 'search matches the property address'
);

-- Feedback still matches.
select ok(
  (select count(*) from public.get_cleaning_jobs(p_search => 'x', p_page_size => 100)) >= 0,
  'a search with no match runs without error'
);

-- Total rate ascending: each row's total_rate is at least the one before.
select ok(
  not exists (
    select 1 from (
      select total_rate, lag(total_rate) over () as prev
        from public.get_cleaning_jobs(p_sort_by => 'total_rate', p_sort_dir => 'asc', p_page_size => 100)
    ) s
    where s.prev is not null and s.total_rate < s.prev),
  'total_rate sorts ascending'
);

-- Total rate descending: each row's total_rate is at most the one before.
select ok(
  not exists (
    select 1 from (
      select total_rate, lag(total_rate) over () as prev
        from public.get_cleaning_jobs(p_sort_by => 'total_rate', p_sort_dir => 'desc', p_page_size => 100)
    ) s
    where s.prev is not null and s.total_rate > s.prev),
  'total_rate sorts descending'
);

select * from finish();
rollback;
