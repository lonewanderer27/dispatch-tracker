-- T3C-F71 (follow-up): get_clients returns one page of the Clients list, searched, sorted and counted
-- 0077 adds p_company_ids: the list can be limited to some companies. The argument is added at the end,
-- so the function is dropped and created again (the old five-argument signature is removed).
-- in the database, the same way get_cleaning_jobs does. The browser holds only the page and the total,
-- so the list stays fast with many clients.
--
-- Search: each word must match the client's name or the text of one of its contacts (contact_search),
-- ignoring case. Sort: name or company. Page size is capped at 100. Each page row carries its company,
-- preferred cleaners and contacts (the list shows them); contact methods are the ones on the contact.
-- security invoker: RLS on clients, companies, preferred_cleaners, cleaners and contacts still decides
-- what the caller sees.
drop function if exists public.get_clients(text, text, text, integer, integer);

create or replace function public.get_clients(
  p_search     text    default null,
  p_sort_by    text    default 'name',
  p_sort_dir   text    default 'asc',
  p_page       integer default 1,
  p_page_size  integer default 10,
  p_company_ids uuid[] default null
)
returns table (
  id                 uuid,
  name               text,
  company_id         uuid,
  company_name       text,
  company_color      text,
  preferred_cleaners jsonb,
  contacts           jsonb,
  total_count        bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_words  text[] := array(
    select lower(w) from regexp_split_to_table(trim(coalesce(p_search, '')), '\s+') as w where w <> ''
  );
begin
  if p_sort_by is null or p_sort_by not in ('name', 'company') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select c.id, c.name, c.company_id, co.name as company_name, co.color_motif as company_color
    from public.clients c
    join public.companies co on co.id = c.company_id
    where (p_company_ids is null or c.company_id = any(p_company_ids))
    and not exists (
      select 1
      from unnest(v_words) as w
      where strpos(lower(c.name), w) = 0
        and strpos(lower(public.contact_search(c)), w) = 0
    )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'name' and p_sort_dir = 'asc'     then lower(f.name) end asc  nulls last,
          case when p_sort_by = 'name' and p_sort_dir = 'desc'    then lower(f.name) end desc nulls last,
          case when p_sort_by = 'company' and p_sort_dir = 'asc'  then lower(f.company_name) end asc  nulls last,
          case when p_sort_by = 'company' and p_sort_dir = 'desc' then lower(f.company_name) end desc nulls last,
          f.id
      ) as pos
    from filtered f
  )
  select
    f.id,
    f.name,
    f.company_id,
    f.company_name,
    f.company_color,
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'cleaner_id', pc.cleaner_id,
          'cleaners', jsonb_build_object(
            'id', cl.id,
            'first_name', cl.first_name,
            'middle_name', cl.middle_name,
            'last_name', cl.last_name
          )
        )
        order by cl.first_name, cl.last_name, cl.id
      ), '[]'::jsonb)
      from public.preferred_cleaners pc
      join public.cleaners cl on cl.id = pc.cleaner_id
      where pc.client_id = f.id
    ),
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', k.id,
          'first_name', k.first_name,
          'last_name', k.last_name,
          'contact_no', k.contact_no,
          'messenger_link', k.messenger_link,
          'whatsapp', k.whatsapp
        )
        order by k.last_name, k.first_name, k.id
      ), '[]'::jsonb)
      from public.contacts k
      where k.client_id = f.id
    ),
    r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_clients(text, text, text, integer, integer, uuid[]) from public, anon;
grant  execute on function public.get_clients(text, text, text, integer, integer, uuid[]) to authenticated;
