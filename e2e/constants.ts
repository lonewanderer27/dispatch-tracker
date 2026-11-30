// Saved sign-ins, one per seeded role. Local seed only, see supabase/seeds/01_users.sql.
export const AUTH = {
  user: 'e2e/.auth/user.json',
  admin: 'e2e/.auth/admin.json',
  superAdmin: 'e2e/.auth/super-admin.json',
} as const

// A list page filtered on one column, e.g. /clients?filters[0][field]=name&... The lists use
// syncWithLocation, so Refine reads the filter from the URL and asks the database for that row
// only, instead of loading every seeded row.
export function listWhere(resource: string, field: string, value: string) {
  const query = new URLSearchParams({
    'filters[0][field]': field,
    'filters[0][operator]': 'eq',
    'filters[0][value]': value,
  })
  return `/${resource}?${query.toString()}`
}
