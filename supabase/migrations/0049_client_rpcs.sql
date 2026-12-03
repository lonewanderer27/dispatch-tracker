-- 0049_client_rpcs: create, update and delete a client in one database transaction.
--
-- save_client saves a client's name and company and its preferred cleaners together, so either all
-- of it is saved or none. Without a client id it creates one; with one it updates that client.
-- delete_client deletes a client; its contacts and preferred cleaners go with it (on delete cascade),
-- and a client with cleaning jobs is refused.
--
-- security invoker: every statement runs as the caller, so the RLS policies decide who may write.
-- The permission check runs first, so a user without it gets 42501 whatever else is wrong.
-- Errors are plain English, with no ids:
--   42501 no permission; 22023 invalid input; 23503 a company, client or cleaner no longer exists
--   or does not match; 23505 a client with that name already exists for the company;
--   23503 with cleaning jobs on delete.

-- save_client(p_company_id, p_name, p_preferred_cleaner_ids, p_client_id): returns the client id.
-- p_client_id is null to create a client.
-- p_preferred_cleaner_ids is the full chosen set. Links already saved are kept as they are; a
-- cleaner newly added must work for the company, and a cleaner not chosen any more is removed.
-- An earlier draft of this function had another signature; drop it if it was applied.
drop function if exists public.save_client(uuid, uuid, text, uuid[]);

create or replace function public.save_client(
  p_company_id            uuid,
  p_name                  text,
  p_preferred_cleaner_ids uuid[] default '{}',
  p_client_id             uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_name        text := btrim(coalesce(p_name, ''));
  v_chosen      uuid[];
  v_new_links   uuid[];
  v_client_id   uuid := p_client_id;
  v_found       integer;
begin
  if p_client_id is null then
    if not public.has_permission('clients', 'create') then
      raise exception 'You do not have permission to create clients' using errcode = '42501';
    end if;
  elsif not public.has_permission('clients', 'update') then
    raise exception 'You do not have permission to change clients' using errcode = '42501';
  end if;

  if v_name = '' then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  if char_length(v_name) > 200 then
    raise exception 'Keep the name under 200 characters' using errcode = '22023';
  end if;
  if p_company_id is null
     or not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;

  select coalesce(array_agg(distinct c), '{}'::uuid[])
    into v_chosen
    from unnest(coalesce(p_preferred_cleaner_ids, '{}'::uuid[])) as c;

  begin
    if p_client_id is null then
      insert into public.clients (company_id, name)
        values (p_company_id, v_name)
        returning id into v_client_id;
    else
      update public.clients
         set company_id = p_company_id, name = v_name
       where id = p_client_id;
      get diagnostics v_found = row_count;
      if v_found = 0 then
        raise exception 'That client no longer exists' using errcode = '23503';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'A client with that name already exists for this company'
      using errcode = '23505';
  end;

  -- A cleaner newly added must work for the company. The company_cleaners rows are locked (for
  -- share) until the transaction ends, as in create_cleaning_job.
  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_links
    from unnest(v_chosen) as c
   where not exists (
     select 1 from public.preferred_cleaners pc
      where pc.client_id = v_client_id and pc.cleaner_id = c
   );
  if cardinality(v_new_links) > 0 then
    perform 1
      from public.company_cleaners cc
     where cc.company_id = p_company_id and cc.cleaner_id = any(v_new_links)
     for share;
    select count(*) into v_found
      from public.company_cleaners cc
     where cc.company_id = p_company_id and cc.cleaner_id = any(v_new_links);
    if v_found <> cardinality(v_new_links) then
      raise exception 'Some cleaners do not work for this company. Remove them and try again.'
        using errcode = '23503';
    end if;
  end if;

  delete from public.preferred_cleaners pc
   where pc.client_id = v_client_id and not (pc.cleaner_id = any(v_chosen));
  insert into public.preferred_cleaners (client_id, cleaner_id)
    select v_client_id, c from unnest(v_chosen) as c
    on conflict (client_id, cleaner_id) do nothing;

  return v_client_id;
end;
$$;

revoke execute on function public.save_client(uuid, text, uuid[], uuid) from public, anon;
grant  execute on function public.save_client(uuid, text, uuid[], uuid) to authenticated;

-- delete_client(p_client_id): deletes one client. Its contacts and preferred cleaners are deleted
-- with it; a client with cleaning jobs is refused, with the message below.
create or replace function public.delete_client(p_client_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if not public.has_permission('clients', 'delete') then
    raise exception 'You do not have permission to delete clients' using errcode = '42501';
  end if;

  -- Only the delete itself is guarded: 23503 is also the code of the not-found error below.
  begin
    delete from public.clients where id = p_client_id;
    get diagnostics v_deleted = row_count;
  exception when foreign_key_violation then
    raise exception 'This client has cleaning jobs, so it cannot be deleted' using errcode = '23503';
  end;

  if v_deleted = 0 then
    raise exception 'That client no longer exists' using errcode = '23503';
  end if;
end;
$$;

revoke execute on function public.delete_client(uuid) from public, anon;
grant  execute on function public.delete_client(uuid) to authenticated;
