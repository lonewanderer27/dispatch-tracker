-- pgTAP: the local seed gives clients preferred cleaners (T3C-B33).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'd0000000-0000-0000-0000-000000000002'),
  4::bigint,
  'Harbour Build has four preferred cleaners'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'e1000000-0000-0000-0000-000000000001'),
  2::bigint,
  'Parker Bexley has two preferred cleaners'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'e1000000-0000-0000-0000-000000000002'),
  1::bigint,
  'Drew Stanhope has one preferred cleaner'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'd0000000-0000-0000-0000-000000000001'),
  0::bigint,
  'Sam Newbie has none, to cover the empty state'
);

select is(
  (select count(distinct client_id) from public.preferred_cleaners),
  3::bigint,
  'exactly three clients have preferred cleaners'
);

-- Re-run the seed insert for one pair: it must not create a duplicate.
insert into public.preferred_cleaners (client_id, cleaner_id)
select 'e1000000-0000-0000-0000-000000000002', id from public.cleaners
 where first_name = 'Nosh' and last_name = 'Maddox'
on conflict (client_id, cleaner_id) do nothing;

select is(
  (select count(*) from public.preferred_cleaners),
  7::bigint,
  'seeding twice creates no duplicate preferred cleaners'
);

select * from finish();
rollback;
