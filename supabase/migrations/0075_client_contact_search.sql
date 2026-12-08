-- T3C-F71: contact_search(clients) is the text of all of a client's contacts (first name, last name,
-- number). PostgREST treats a function of a table row as a computed column, so the clients list can
-- search it like a column: ?or=(name.ilike.*amy*,contact_search.ilike.*amy*).
-- security invoker: the caller sees only the contacts that RLS lets them read.
create or replace function public.contact_search(c public.clients)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    string_agg(concat_ws(' ', ct.first_name, ct.last_name, ct.contact_no), ' ' order by ct.id),
    ''
  )
  from public.contacts ct
  where ct.client_id = c.id
$$;

revoke execute on function public.contact_search(public.clients) from public, anon;
grant execute on function public.contact_search(public.clients) to authenticated;
