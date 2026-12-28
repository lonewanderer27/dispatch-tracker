import type { AppSupabaseClient } from '@/shared/supabase'
import type { Cleaner, Client, ClientListContact } from '@/types/db'

const CLIENT_SELECT =
  'id, name, company_id, created_at, companies(id, name, color_motif), ' +
  'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
  'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)'

export type ClientDetail = Pick<Client, 'id' | 'name' | 'company_id' | 'created_at'> & {
  companies: { id: string; name: string; color_motif: string } | null
  preferred_cleaners: { cleaner_id: string; cleaners: Cleaner | null }[]
  contacts: ClientListContact[]
}

/** Reads one client with its company, preferred cleaners and contacts; null when missing. */
export async function fetchClient(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientDetail | null> {
  const { data, error } = await client
    .from('clients')
    .select(CLIENT_SELECT)
    .eq('id', clientId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as ClientDetail | null
}
