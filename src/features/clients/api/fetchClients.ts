import type { AppSupabaseClient } from '@/shared/supabase'
import type { ClientQuery } from '@/features/clients/utils/clientQuery'
import type { ClientListRow } from '@/types/db'

/** One page of the Clients list, as the list's rows, with the total of every match. */
export interface ClientPage {
  rows: ClientListRow[]
  total: number
}

/** The row get_clients returns, before it is shaped as a ClientListRow. */
interface ClientPageRow {
  id: string
  name: string
  company_id: string
  company_name: string
  company_color: string
  preferred_cleaners: ClientListRow['preferred_cleaners']
  contacts: ClientListRow['contacts']
  created_at: string
  total_count: number
}

/** Calls get_clients: one page of clients, searched and sorted in the database. */
export async function fetchClients(
  client: AppSupabaseClient,
  query: ClientQuery,
): Promise<ClientPage> {
  const { data, error } = await client.rpc('get_clients', {
    p_search: query.search.trim() === '' ? undefined : query.search,
    p_company_ids: query.companyIds.length > 0 ? query.companyIds : undefined,
    p_sort_by: query.sortBy,
    p_sort_dir: query.sortDir,
    p_page: query.page,
    p_page_size: query.pageSize,
  })
  if (error) throw new Error(error.message)
  // Null only when the call failed, and that case has thrown above.
  const pageRows = (data as unknown as ClientPageRow[] | null) ?? []
  const rows: ClientListRow[] = pageRows.map((row) => ({
    id: row.id,
    name: row.name,
    company_id: row.company_id,
    created_at: row.created_at,
    companies: { name: row.company_name, color_motif: row.company_color },
    preferred_cleaners: row.preferred_cleaners,
    contacts: row.contacts,
  }))
  return { rows, total: pageRows[0]?.total_count ?? 0 }
}
