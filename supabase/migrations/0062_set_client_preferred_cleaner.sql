-- 0062_set_client_preferred_cleaner: the cleaner pickers mark one cleaner as preferred for a client
-- with a click on a star (set_client_preferred_cleaner). It touches one preferred_cleaners row, so
-- unlike save_client it needs neither the client's name and company nor the full set of cleaners.
--
-- security invoker: every statement runs as the caller, so the RLS policies decide who may write.
-- The permission check runs first. Errors are plain English, with no ids:
--   42501 no permission; 23503 the client no longer exists, or the cleaner does not work for the
--   client's company. Marking an already preferred cleaner, or unmarking one that is not, is a no-op.
create or replace function public.set_client_preferred_cleaner(
  p_client_id  uuid,
  p_cleaner_id uuid,
  p_preferred  boolean default true
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_company_id uuid;
begin
  if not public.has_permission('preferred_cleaners', case when p_preferred then 'create' else 'delete' end) then
    raise exception 'You do not have permission to change preferred cleaners' using errcode = '42501';
  end if;

  select company_id into v_company_id from public.clients where id = p_client_id;
  if not found then
    raise exception 'That client no longer exists' using errcode = '23503';
  end if;

  if p_preferred then
    -- The company_cleaners row is locked (for share) until the transaction ends, as in save_client.
    perform 1
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = p_cleaner_id
     for share;
    if not found then
      raise exception 'That cleaner does not work for this client''s company' using errcode = '23503';
    end if;
    insert into public.preferred_cleaners (client_id, cleaner_id)
      values (p_client_id, p_cleaner_id)
      on conflict (client_id, cleaner_id) do nothing;
  else
    delete from public.preferred_cleaners
     where client_id = p_client_id and cleaner_id = p_cleaner_id;
  end if;
end;
$$;

revoke execute on function public.set_client_preferred_cleaner(uuid, uuid, boolean) from public, anon;
grant  execute on function public.set_client_preferred_cleaner(uuid, uuid, boolean) to authenticated;
