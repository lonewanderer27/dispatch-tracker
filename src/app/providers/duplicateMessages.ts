/**
 * The unique constraints a user can hit by saving a duplicate, and the sentence to show for each.
 * Named after the constraint in 0047 (clients_company_name_key, contacts_client_person_key).
 */
const DUPLICATE_MESSAGES = new Map<string, string>([
  ['clients_company_name_key', 'A client with this name already exists for this company.'],
  ['contacts_client_person_key', 'This contact already exists for this client.'],
])

/**
 * The sentence to show when a save breaks one of those unique constraints, or undefined for any other
 * error. Postgres names the constraint in the message: `... violates unique constraint "name"`.
 */
export function duplicateMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const { code, message } = error as { code?: unknown; message?: unknown }
  if (code !== '23505' || typeof message !== 'string') return undefined
  const constraint = /unique constraint "([^"]+)"/.exec(message)?.[1]
  return constraint === undefined ? undefined : DUPLICATE_MESSAGES.get(constraint)
}
