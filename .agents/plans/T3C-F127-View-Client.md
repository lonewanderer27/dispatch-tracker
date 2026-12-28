# T3C-F127 View client: read-only client profile with contacts, properties, cleaning jobs and invoices

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## User story

As anyone on the team, I want to open a client's read-only View page from the Clients list (and from client links in Cleaning Jobs and Invoices) so that I can see their company, preferred cleaners, contacts, properties (with addresses, types, square footage, and parking instructions), cleaning job history, and invoices in one place, and (as an Admin) jump straight to editing the client or creating an invoice.

## Why

Cleaning Jobs (`CleaningJobShow`) and Invoices (`InvoiceShow`) both have read-only View pages (`/cleaning-jobs/show/:id` and `/invoices/show/:id`) accessible to every signed-in role. Clients currently only have List, Create, and Edit (`/clients`, `/clients/create`, `/clients/edit/:id`):

- A `User` role cannot open `/clients/edit/:id` to inspect a client's full property details (property type, square feet, parking instructions) or full history because Edit is Admin-only.
- Even for an Admin, there is no single screen that brings together a client's contacts, property details, cleaning jobs, and invoices without jumping across three different lists.

## Facts (verified 2026-12-28)

1. Branch `main` (HEAD `baf26ea`). Create the feature branch from `main` after checking `main` is up to date.
2. `src/features/clients/routes.tsx` (lines 1-31) defines `clientsFeature` with `list: '/clients'`, `create: '/clients/create'`, `edit: '/clients/edit/:id'` and no `show` route; there is no `src/features/clients/routes.test.tsx`.
3. `src/app/providers/accessControlProvider.ts` (lines 10-27) already lists `'clients'` in `ADMIN_WRITE_ONLY` and defines `READ_ACTIONS = new Set(['list', 'show'])`, so every signed-in role (including `User`) has `can({ resource: 'clients', action: 'show' }) === true`, while `edit` and `create` are restricted to Admin and Super Admin.
4. Database permissions in `supabase/migrations/`: `clients` (`0007`), `contacts` (`0008`), `property_types` (`0018`), `properties` (`0019`), `cleaning_jobs` (`0022`), `preferred_cleaners` (`0048`), `invoices` (`0056`), and `get_client_properties` (`0074`) all grant read (`select` / `execute`) access to the `User` role (`30000000-0000-0000-0000-000000000002`).
5. `src/features/clients/utils/clientKeys.ts` (lines 1-12) exports `CLIENT_LIST_STALE_TIME_MS`, `clientListKey`, and `clientListPageKey`.
6. `src/features/clients/hooks/useClientProperties.ts` (lines 1-28) calls `get_client_properties` and returns `{ properties: ClientProperty[], isLoaded, error }` where `ClientProperty` (`src/types/db.ts`, lines 74-81) includes `id`, `client_id`, `property_type_id`, `sqft`, `parking_instructions`, and `summary_address`.
7. `src/features/clients/pages/ClientList.tsx` (lines 54-65, 162-186, 313-376) implements an inline `Create invoice` flow (`fetchDoneJobsForClient`, `fetchInvoicesForCleaningJobs`, `ClientDoneJobsModal`, `ExistingInvoicesModal`) and renders `<EditButton hideText size="small" recordItemId={record.id} />` in the `actions` column without a `<ShowButton>`.
8. `src/features/clients/pages/ClientList.test.tsx` (lines 1-299) mocks `@refinedev/antd` with `{ List, EditButton }` and tests the `Create invoice` modal flow.
9. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` (lines 522-525) has `// TODO: link to the view client page instead of the clients list once that page exists.` linking `client_name` to `/clients?q=...` (and `CleaningJobList.test.tsx` lines 767-773 tests that link). `CleaningJobListRow` already has `client_id`.
10. `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` (lines 405-409) renders `job?.clients?.name ?? '-'` inside `<FieldItem label="Client" gap={2}>` as plain `<Typography.Text>` while `job.client_id` is already present (tested in `CleaningJobShow.test.tsx` lines 188-202).
11. `src/features/invoices/pages/InvoiceShow.tsx` (lines 126-128) renders `<BillToName name={invoice.clients?.name ?? invoice.bill_to_company?.name} />` as plain text while `invoice.client_id` is already present (`InvoiceListRow` from `get_invoices` does not carry `client_id`).
12. `src/features/clients/` unit tests pass (`30` test files, `98` tests) under `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= ./node_modules/.bin/vitest run src/features/clients/`.
13. End-user docs in `docs-site/src/content/docs/`: `clients-cleaners-companies/clients.md` (lines 1-28) documents `/clients`, `/clients/create`, and `/clients/edit/<id>` without a View section; `cleaning-jobs/jobs-list-and-filters.md` (line 29) says `Client name: Opens the Clients list filtered to that client.`; `invoices/creating-invoices.md` (line 19) only mentions the Clients list; `e2e/docs/screenshots.docs.ts` (lines 163-171) captures `22-clients-list.png` and `23-client-edit.png` (screenshots currently run `01` through `30`). Seeded client `e1000000-0000-0000-0000-000000000002` (`Drew Stanhope`) has a contact, property (`21536 Silverton Boulevard, Spruce Grove, AB, T7T 3Y9, CA`), preferred cleaner, cleaning jobs, and an invoice.

## Decisions already made (do not reopen)

- **Route and access**: Add `show: '/clients/show/:id'` to `clientsFeature.resource` and `<Route path="show/:id" element={<ClientShow />} />` lazy-loaded in `src/features/clients/routes.tsx` (ADR 0023). No `<CanAccess>` wrapper on the Show route: every signed-in role (`User`, `Admin`, `Super Admin`) can read it, matching `CleaningJobShow` and `InvoiceShow`.
- **Header actions**: Use Refine `<Show title={client ? client.name : 'Client'} isLoading={isLoading} canDelete={false} canEdit={false} headerButtons={...}>`. Inside `headerButtons`, show:
  - `Create invoice` button (only when `canCreateInvoice` is true), launching the same Done-jobs picker / invoice creation check flow as `ClientList`.
  - `<EditButton resource="clients" recordItemId={client.id} accessControl={{ enabled: true, hideIfUnauthorized: true }} />` so `User` sees a clean read-only header without Edit or Delete.
- **No duplicate invoice-modal logic**: Extract the client `Create invoice` modal flow from `ClientList.tsx` into `src/features/clients/hooks/useClientInvoiceModal.ts` so `ClientList` and `ClientShow` share one implementation.
- **404 / error handling**: Add `ClientNotFound` (matching `InvoiceNotFound`) when `!isLoading && (error || !client)`.
- **Page sections**: Two-column responsive layout (`Row gutter={[24, 24]}`):
  - Left (`xs={24} lg={10}`): **Client** card (Name, Company as `CompanyTag`, Preferred cleaners as `PreferredCleanerTags`), **Contacts** card (reusing `ClientContactDetails`, or muted `No contacts`), **Properties** card (reusing `useClientProperties([id])` + `property_types` list: Address via `AddressLink`, Property type name, Square feet, Parking instructions).
  - Right (`xs={24} lg={14}`): **Cleaning jobs** card (newest first, 5 rows per page via Antd `Table` with `hideOnSinglePage`, linking each job to `/cleaning-jobs/show/:id`, plus a `View in Cleaning Jobs` link to `/cleaning-jobs?range=all&client=<id>`), and **Invoices** card (newest first, 5 rows per page, voided rows dimmed to `opacity: 0.55`, linking each invoice to `/invoices/show/:id`, plus a `View in Invoices` link to `/invoices?billTo=<id>&void=1`).
- **Cross-links into View Client**: Link client names on `CleaningJobList` (replacing the existing `TODO` from `/clients?q=...`), `CleaningJobShow`, and `InvoiceShow` (when `invoice.client_id` is set) directly to `/clients/show/<client_id>`. Leave `InvoiceList` untouched because `get_invoices` does not return `bill_to_id` (would require a DB migration).
- **Tests must not need `.env.local`**: Every new test that reaches `@/shared/supabase` mocks `@/shared/supabase` (or mocks the hook/page), and `routes.test.tsx` wraps `<Routes>` in `<Suspense fallback={null}>` with mocked page components.
- **End-user docs (`docs-site/`)**: Add a **Viewing a client (`/clients/show/<id>`)** section to `docs-site/src/content/docs/clients-cleaners-companies/clients.md` (plus mention the View button in the Clients list section), update the client-link bullet in `docs-site/src/content/docs/cleaning-jobs/jobs-list-and-filters.md` and the Create invoice bullet in `docs-site/src/content/docs/invoices/creating-invoices.md`, and add `31-client-show.png` (captured from seeded client `e1000000-0000-0000-0000-000000000002`, `Drew Stanhope`) in `e2e/docs/screenshots.docs.ts` so `pnpm docs:screenshots` refreshes `22-clients-list.png` (showing the new View icon) and creates `31-client-show.png`.

## Out of scope

- Adding `<CanAccess>` to `/clients/create` or `/clients/edit/:id`.
- Linking `InvoiceList` rows to `/clients/show/:id` (since `get_invoices` does not currently return `bill_to_id`).
- Inline editing on `ClientShow` or adding a Delete button to `ClientShow`.
- A new Playwright spec (0012 keeps the e2e suite lean).

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F127-View-Client
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients/
pnpm lint && pnpm typecheck
```

**Expect:** Branch `feat/T3C-F127-View-Client` created from `main`; `30` client test files (`98` tests) pass; `lint` and `typecheck` pass with 0 errors. **Otherwise stop and report.**

---

### Step 1. Query keys and client detail / jobs / invoices APIs

Edit `src/features/clients/utils/clientKeys.ts`:

- **Find:**

```ts
export const clientListPageKey = (query: ClientQuery) => [...clientListKey, 'page', query] as const
```

- **Replace with:**

```ts
export const clientListPageKey = (query: ClientQuery) => [...clientListKey, 'page', query] as const

export const clientDetailKey = (id: string) => ['client-detail', id] as const

export const clientJobsKey = (id: string) => ['client-jobs', id] as const

export const clientInvoicesKey = (id: string) => ['client-invoices', id] as const
```

Create `src/features/clients/utils/clientKeys.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import {
  clientDetailKey,
  clientInvoicesKey,
  clientJobsKey,
  clientListKey,
  clientListPageKey,
} from '@/features/clients/utils/clientKeys'
import { DEFAULT_CLIENT_QUERY } from '@/features/clients/utils/clientQuery'

describe('clientKeys', () => {
  it('builds distinct query keys for list, detail, jobs and invoices', () => {
    expect(clientListPageKey(DEFAULT_CLIENT_QUERY)).toEqual([
      ...clientListKey,
      'page',
      DEFAULT_CLIENT_QUERY,
    ])
    expect(clientDetailKey('c1')).toEqual(['client-detail', 'c1'])
    expect(clientJobsKey('c1')).toEqual(['client-jobs', 'c1'])
    expect(clientInvoicesKey('c1')).toEqual(['client-invoices', 'c1'])
  })
})
```

Create `src/features/clients/api/fetchClient.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Cleaner, Client, ClientListContact } from '@/types/db'

const CLIENT_SELECT =
  'id, name, company_id, companies(id, name, color_motif), ' +
  'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
  'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)'

export type ClientDetail = Pick<Client, 'id' | 'name' | 'company_id'> & {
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
```

Create `src/features/clients/api/fetchClient.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchClient } from '@/features/clients/api/fetchClient'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(() => Promise.resolve(result))
  const eq = vi.fn(() => ({ maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq }
}

describe('fetchClient', () => {
  it('reads the client with its company, preferred cleaners and contacts', async () => {
    const row = { id: 'c1', name: 'Xavier Ashby', company_id: 'co1' }
    const { client, from, select, eq } = clientReturning({ data: row, error: null })
    await expect(fetchClient(client, 'c1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('clients')
    expect(select).toHaveBeenCalledWith(
      'id, name, company_id, companies(id, name, color_motif), ' +
        'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
        'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
    )
    expect(eq).toHaveBeenCalledWith('id', 'c1')
  })

  it('returns null when the client does not exist', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchClient(client, 'missing')).resolves.toBeNull()
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'invalid input syntax' } })
    await expect(fetchClient(client, 'bad')).rejects.toThrow('invalid input syntax')
  })
})
```

Create `src/features/clients/api/fetchClientJobs.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Cleaner } from '@/types/db'

const CLIENT_JOBS_SELECT =
  'id, schedule, rate, est_hours, description, property_id, ' +
  'cleaning_statuses(name, color_motif), ' +
  'cleaning_job_cleaning_types(cleaning_types(name, color_motif)), ' +
  'cleaning_job_assignments(cleaners(id, first_name, middle_name, last_name))'

export interface ClientJobRow {
  id: string
  schedule: string
  rate: number
  est_hours: number
  description: string | null
  property_id: string
  cleaning_statuses: { name: string; color_motif: string } | null
  cleaning_job_cleaning_types: {
    cleaning_types: { name: string; color_motif: string } | null
  }[]
  cleaning_job_assignments: {
    cleaners: Cleaner | null
  }[]
}

/** Fetches every cleaning job of one client, newest first. */
export async function fetchClientJobs(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientJobRow[]> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(CLIENT_JOBS_SELECT)
    .eq('client_id', clientId)
    .order('schedule', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as ClientJobRow[]
}
```

Create `src/features/clients/api/fetchClientJobs.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchClientJobs } from '@/features/clients/api/fetchClientJobs'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const order = vi.fn(() => Promise.resolve(result))
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq, order }
}

describe('fetchClientJobs', () => {
  it('fetches the client cleaning jobs ordered newest first', async () => {
    const rows = [{ id: 'j1', schedule: '2026-12-01T09:00:00+00:00', rate: 150 }]
    const { client, from, select, eq, order } = clientReturning({ data: rows, error: null })
    await expect(fetchClientJobs(client, 'c1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(select).toHaveBeenCalledWith(
      'id, schedule, rate, est_hours, description, property_id, ' +
        'cleaning_statuses(name, color_motif), ' +
        'cleaning_job_cleaning_types(cleaning_types(name, color_motif)), ' +
        'cleaning_job_assignments(cleaners(id, first_name, middle_name, last_name))',
    )
    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(order).toHaveBeenCalledWith('schedule', { ascending: false })
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'No access' } })
    await expect(fetchClientJobs(client, 'c1')).rejects.toThrow('No access')
  })
})
```

Create `src/features/clients/api/fetchClientInvoices.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

const CLIENT_INVOICES_SELECT =
  'id, invoice_number, invoice_date, due_date, total, paid_amount, invoice_status_id, ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name, color_motif)'

export interface ClientInvoiceRow {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string | null
  total: number
  paid_amount: number
  invoice_status_id: string
  issuer: { name: string; color_motif: string } | null
}

/** Fetches every invoice billed to one client, newest first. */
export async function fetchClientInvoices(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientInvoiceRow[]> {
  const { data, error } = await client
    .from('invoices')
    .select(CLIENT_INVOICES_SELECT)
    .eq('client_id', clientId)
    .order('invoice_date', { ascending: false })
    .order('invoice_number', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as ClientInvoiceRow[]
}
```

Create `src/features/clients/api/fetchClientInvoices.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchClientInvoices } from '@/features/clients/api/fetchClientInvoices'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const orderNumber = vi.fn(() => Promise.resolve(result))
  const orderDate = vi.fn(() => ({ order: orderNumber }))
  const eq = vi.fn(() => ({ order: orderDate }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    eq,
    orderDate,
    orderNumber,
  }
}

describe('fetchClientInvoices', () => {
  it('fetches the client invoices ordered newest first', async () => {
    const rows = [{ id: 'i1', invoice_number: 'TT-20261201-01', total: 210 }]
    const { client, from, select, eq, orderDate, orderNumber } = clientReturning({
      data: rows,
      error: null,
    })
    await expect(fetchClientInvoices(client, 'c1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('invoices')
    expect(select).toHaveBeenCalledWith(
      'id, invoice_number, invoice_date, due_date, total, paid_amount, invoice_status_id, ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name, color_motif)',
    )
    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(orderDate).toHaveBeenCalledWith('invoice_date', { ascending: false })
    expect(orderNumber).toHaveBeenCalledWith('invoice_number', { ascending: false })
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'No access' } })
    await expect(fetchClientInvoices(client, 'c1')).rejects.toThrow('No access')
  })
})
```

**Gate:**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients/
```

**Expect:** `lint` and `typecheck` pass with 0 errors; `34` test files pass.

---

### Step 2. Hooks (`useClient`, `useClientJobs`, `useClientInvoices`, `useClientInvoiceModal`)

Create `src/features/clients/hooks/useClient.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClient } from '@/features/clients/api/fetchClient'
import { clientDetailKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** One client for the View page. `data` is null when it does not exist. */
export function useClient(clientId: string | undefined) {
  return useQuery({
    queryKey: clientDetailKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClient(supabase, clientId) : skipToken,
  })
}
```

Create `src/features/clients/hooks/useClient.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClient } from '@/features/clients/hooks/useClient'

const fetchClient = vi.fn()

vi.mock('@/features/clients/api/fetchClient', () => ({
  fetchClient: (...args: unknown[]) => fetchClient(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClient', () => {
  it('loads the client when an id is given', async () => {
    const client = { id: 'c1', name: 'Xavier Ashby' }
    fetchClient.mockResolvedValue(client)
    const { result } = renderHook(() => useClient('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClient).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(client)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClient(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClient).not.toHaveBeenCalled()
  })
})
```

Create `src/features/clients/hooks/useClientJobs.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClientJobs } from '@/features/clients/api/fetchClientJobs'
import { clientJobsKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** All cleaning jobs for one client, newest first. */
export function useClientJobs(clientId: string | undefined) {
  return useQuery({
    queryKey: clientJobsKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClientJobs(supabase, clientId) : skipToken,
  })
}
```

Create `src/features/clients/hooks/useClientJobs.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientJobs } from '@/features/clients/hooks/useClientJobs'

const fetchClientJobs = vi.fn()

vi.mock('@/features/clients/api/fetchClientJobs', () => ({
  fetchClientJobs: (...args: unknown[]) => fetchClientJobs(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClientJobs', () => {
  it('loads the jobs when an id is given', async () => {
    const jobs = [{ id: 'j1' }]
    fetchClientJobs.mockResolvedValue(jobs)
    const { result } = renderHook(() => useClientJobs('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClientJobs).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(jobs)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClientJobs(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClientJobs).not.toHaveBeenCalled()
  })
})
```

Create `src/features/clients/hooks/useClientInvoices.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClientInvoices } from '@/features/clients/api/fetchClientInvoices'
import { clientInvoicesKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** All invoices billed directly to one client, newest first. */
export function useClientInvoices(clientId: string | undefined) {
  return useQuery({
    queryKey: clientInvoicesKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClientInvoices(supabase, clientId) : skipToken,
  })
}
```

Create `src/features/clients/hooks/useClientInvoices.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientInvoices } from '@/features/clients/hooks/useClientInvoices'

const fetchClientInvoices = vi.fn()

vi.mock('@/features/clients/api/fetchClientInvoices', () => ({
  fetchClientInvoices: (...args: unknown[]) => fetchClientInvoices(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useClientInvoices', () => {
  it('loads the invoices when an id is given', async () => {
    const invoices = [{ id: 'i1' }]
    fetchClientInvoices.mockResolvedValue(invoices)
    const { result } = renderHook(() => useClientInvoices('c1'), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchClientInvoices).toHaveBeenCalledWith({}, 'c1')
    expect(result.current.data).toEqual(invoices)
  })

  it('does not fetch when id is undefined', () => {
    const { result } = renderHook(() => useClientInvoices(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchClientInvoices).not.toHaveBeenCalled()
  })
})
```

Create `src/features/clients/hooks/useClientInvoiceModal.ts` with exactly this content:

```ts
import { useCan } from '@refinedev/core'
import { App } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import type { ClientDoneJobsModalProps } from '@/features/clients/components/ClientDoneJobsModal'
import type { ExistingInvoicesModalProps } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export interface ClientInvoiceTarget {
  id: string
  name: string
  company_id: string
}

/**
 * Shared "Create invoice" flow for a client (used by ClientList and ClientShow): checks for Done
 * jobs, opens ClientDoneJobsModal to pick which jobs to bill (or create a blank invoice), and
 * runs the existing-invoice duplicate check before navigating to `/invoices/create`.
 */
export function useClientInvoiceModal(): {
  canCreateInvoice: boolean
  invoicingClientId: string | null
  isBusy: boolean
  startForClient: (client: ClientInvoiceTarget) => Promise<void>
  doneJobsModalProps: ClientDoneJobsModalProps
  existingInvoicesModalProps: ExistingInvoicesModalProps
} {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
  const [pickerState, setPickerState] = useState<{
    client: ClientInvoiceTarget
    jobs: InvoiceJobPrefillSource[]
    existingInvoices: ExistingJobInvoice[]
  } | null>(null)

  const startForClient = async (client: ClientInvoiceTarget) => {
    if (invoicingClientId !== null || invoiceCheck.isChecking) return
    setInvoicingClientId(client.id)
    try {
      const doneJobs = await fetchDoneJobsForClient(supabase, client.id, client.company_id)
      if (doneJobs.length === 0) {
        void navigate(
          buildCreateInvoiceUrlForClient(client.id, client.company_id, jobPrefillOptions),
        )
        return
      }
      const existingInvoices = await fetchInvoicesForCleaningJobs(
        supabase,
        doneJobs.map((job) => job.id),
      )
      setPickerState({ client, jobs: doneJobs, existingInvoices })
    } catch (err) {
      const text =
        err instanceof Error && err.message !== ''
          ? err.message
          : 'Could not load cleaning jobs for client'
      void message.error(text)
    } finally {
      setInvoicingClientId(null)
    }
  }

  const doneJobsModalProps: ClientDoneJobsModalProps = {
    open: pickerState !== null,
    clientName: pickerState?.client.name ?? '',
    jobs: pickerState?.jobs ?? [],
    existingInvoices: pickerState?.existingInvoices ?? [],
    timeZone,
    onClose: () => {
      setPickerState(null)
    },
    onCreateBlank: () => {
      if (!pickerState) return
      const url = buildCreateInvoiceUrlForClient(
        pickerState.client.id,
        pickerState.client.company_id,
        jobPrefillOptions,
      )
      setPickerState(null)
      void navigate(url)
    },
    onCreateForJobs: (selectedJobs) => {
      setPickerState(null)
      const selectedIds = selectedJobs.map((job) => job.id)
      const opts = { ...jobPrefillOptions, timeZone }
      void invoiceCheck.checkAndProceed({
        cleaningJobIds: selectedIds,
        createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, opts),
        buildUrlForJobIds: (ids) =>
          buildCreateInvoiceUrlFromJobs(
            selectedJobs.filter((job) => ids.includes(job.id)),
            opts,
          ),
        jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
      })
    },
  }

  return {
    canCreateInvoice: canCreateInvoice?.can === true,
    invoicingClientId,
    isBusy: invoicingClientId !== null || invoiceCheck.isChecking,
    startForClient,
    doneJobsModalProps,
    existingInvoicesModalProps: invoiceCheck.modalProps,
  }
}
```

Create `src/features/clients/hooks/useClientInvoiceModal.test.tsx` with exactly this content:

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientInvoiceModal } from '@/features/clients/hooks/useClientInvoiceModal'

const fetchDoneJobsForClient = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()
const checkAndProceed = vi.fn()
const messageError = vi.fn()
const accessMock = vi.hoisted(() => ({ canCreateInvoice: true }))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: accessMock.canCreateInvoice } }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: [],
  }),
}))
vi.mock('@/shared/invoice-check/useInvoiceCreationCheck', () => ({
  useInvoiceCreationCheck: () => ({
    isChecking: false,
    checkingJobIds: [],
    checkAndProceed,
    modalProps: { invoices: null, onClose: vi.fn() },
  }),
}))
vi.mock('@/features/clients/api/fetchDoneJobsForClient', () => ({
  fetchDoneJobsForClient: (...args: unknown[]) => fetchDoneJobsForClient(...args) as unknown,
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const CO_ID = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const JOB_ID = 'e3000000-0000-0000-0000-000000000001'

let latestPath = ''
function PathSpy() {
  const loc = useLocation()
  latestPath = `${loc.pathname}${loc.search}`
  return null
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/clients']}>
      <PathSpy />
      {children}
    </MemoryRouter>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  latestPath = ''
  accessMock.canCreateInvoice = true
})

describe('useClientInvoiceModal', () => {
  it('navigates directly to blank invoice creation when the client has no Done jobs', async () => {
    fetchDoneJobsForClient.mockResolvedValue([])
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(latestPath).toBe(
      `/invoices/create?issuer=b0000000-0000-0000-0000-000000000001&client=${CLIENT_ID}`,
    )
    expect(result.current.doneJobsModalProps.open).toBe(false)
  })

  it('opens the Done jobs picker when the client has Done jobs', async () => {
    fetchDoneJobsForClient.mockResolvedValue([
      {
        id: JOB_ID,
        company_id: CO_ID,
        client_id: CLIENT_ID,
        description: 'Clean',
        rate: 120,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [],
      },
    ])
    fetchInvoicesForCleaningJobs.mockResolvedValue([])
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(result.current.doneJobsModalProps.open).toBe(true)
    expect(result.current.doneJobsModalProps.clientName).toBe('Xavier')
    expect(result.current.doneJobsModalProps.jobs).toHaveLength(1)
  })

  it('reports an error when loading Done jobs fails', async () => {
    fetchDoneJobsForClient.mockRejectedValue(new Error('Network down'))
    const { result } = renderHook(() => useClientInvoiceModal(), { wrapper })
    await act(async () => {
      await result.current.startForClient({ id: CLIENT_ID, name: 'Xavier', company_id: CO_ID })
    })
    expect(messageError).toHaveBeenCalledWith('Network down')
  })
})
```

**Gate:**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients/
```

**Expect:** `lint` and `typecheck` pass with 0 errors; `38` test files pass.

---

### Step 3. `ClientNotFound` and `ClientShow`

Create `src/features/clients/components/ClientNotFound.tsx` with exactly this content:

```tsx
import { Button, Result } from 'antd'
import { useNavigate } from 'react-router'

interface Props {
  /** The load error, when the client could not be read; otherwise it does not exist. */
  error?: Error | null
}

/** Shown by the View page when the client in the URL does not exist or cannot be read. */
export function ClientNotFound({ error }: Props) {
  const navigate = useNavigate()
  return (
    <Result
      status={error ? 'error' : '404'}
      title={error ? 'The client could not be loaded' : 'Client not found'}
      subTitle={error?.message ?? 'It may have been removed, or the link is wrong.'}
      extra={
        <Button
          type="primary"
          onClick={() => {
            void navigate('/clients')
          }}
        >
          Back to clients
        </Button>
      }
    />
  )
}
```

Create `src/features/clients/components/ClientNotFound.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ClientNotFound } from '@/features/clients/components/ClientNotFound'

function PathProbe() {
  return <div data-testid="path">{useLocation().pathname}</div>
}

describe('ClientNotFound', () => {
  it('shows 404 copy and navigates back to the clients list', async () => {
    render(
      <MemoryRouter initialEntries={['/clients/show/nope']}>
        <ClientNotFound />
        <PathProbe />
      </MemoryRouter>,
    )
    expect(screen.getByText('Client not found')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to clients' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/clients')
  })

  it('shows the load error when one is given', () => {
    render(
      <MemoryRouter>
        <ClientNotFound error={new Error('Permission denied')} />
      </MemoryRouter>,
    )
    expect(screen.getByText('The client could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('Permission denied')).toBeInTheDocument()
  })
})
```

Create `src/features/clients/pages/ClientShow.tsx` with exactly this content:

```tsx
import { useMemo } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useList } from '@refinedev/core'
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Flex,
  Row,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd'
import { Link, useParams } from 'react-router'
import type { ClientInvoiceRow } from '@/features/clients/api/fetchClientInvoices'
import type { ClientJobRow } from '@/features/clients/api/fetchClientJobs'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
import { ClientNotFound } from '@/features/clients/components/ClientNotFound'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClient } from '@/features/clients/hooks/useClient'
import { useClientInvoiceModal } from '@/features/clients/hooks/useClientInvoiceModal'
import { useClientInvoices } from '@/features/clients/hooks/useClientInvoices'
import { useClientJobs } from '@/features/clients/hooks/useClientJobs'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import { invoiceStatus, VOID_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Tables } from '@/types/db'

const DESCRIPTION_STYLES = { label: { width: 150 } } as const
const NO_JOBS: ClientJobRow[] = []
const NO_INVOICES: ClientInvoiceRow[] = []

function SectionTitle({ children }: { children: string }) {
  return (
    <Typography.Title level={5} style={{ margin: 0 }}>
      {children}
    </Typography.Title>
  )
}

/**
 * Read-only View Client page for every role: client overview (company, preferred cleaners),
 * contacts, properties (with addresses, types, square feet, parking instructions), cleaning job
 * history, and invoices. Admin and Super Admin also see Create invoice and Edit in the header.
 */
export function ClientShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { data: client, isLoading, error } = useClient(id)
  const clientIds = useMemo(() => (id ? [id] : []), [id])
  const {
    properties,
    isLoaded: propertiesLoaded,
    error: propertiesError,
  } = useClientProperties(clientIds)
  const { result: propertyTypeRows } = useList<Tables<'property_types'>>({
    resource: 'property_types',
    pagination: { mode: 'off' },
  })
  const jobsQuery = useClientJobs(id)
  const invoicesQuery = useClientInvoices(id)
  const invoiceModal = useClientInvoiceModal()

  const propertyTypeNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of (propertyTypeRows.data as Tables<'property_types'>[] | undefined) ?? []) {
      map.set(row.id, row.name)
    }
    return map
  }, [propertyTypeRows.data])

  const propertyAddressById = useMemo(() => {
    const map = new Map<string, string>()
    for (const property of properties) {
      map.set(property.id, property.summary_address)
    }
    return map
  }, [properties])

  if (!isLoading && (error || !client)) return <ClientNotFound error={error} />

  const preferredCleaners = (client?.preferred_cleaners ?? []).flatMap((link) =>
    link.cleaners ? [link.cleaners] : [],
  )
  const jobs = jobsQuery.data ?? NO_JOBS
  const invoices = invoicesQuery.data ?? NO_INVOICES

  const jobColumns: TableColumnsType<ClientJobRow> = [
    {
      key: 'schedule',
      title: 'Date',
      render: (_, job) => (
        <Link to={`/cleaning-jobs/show/${job.id}`}>{formatSchedule(job.schedule, timeZone)}</Link>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, job) =>
        job.cleaning_statuses ? (
          <ColorMotifTag motif={job.cleaning_statuses.color_motif}>
            {job.cleaning_statuses.name}
          </ColorMotifTag>
        ) : (
          '-'
        ),
    },
    {
      key: 'types',
      title: 'Types',
      render: (_, job) => {
        const types = job.cleaning_job_cleaning_types.flatMap((link) =>
          link.cleaning_types ? [link.cleaning_types] : [],
        )
        if (types.length === 0) return '-'
        return (
          <Space wrap size={[4, 4]}>
            {types.map((type, index) => (
              <ColorMotifTag key={index} motif={type.color_motif}>
                {type.name}
              </ColorMotifTag>
            ))}
          </Space>
        )
      },
    },
    {
      key: 'property',
      title: 'Property',
      render: (_, job) => propertyAddressById.get(job.property_id) ?? '-',
    },
    {
      key: 'cleaners',
      title: 'Cleaners',
      render: (_, job) => {
        const names = job.cleaning_job_assignments.flatMap((link) =>
          link.cleaners ? [cleanerLabel(link.cleaners)] : [],
        )
        if (names.length === 0) {
          return <Typography.Text type="secondary">Unassigned</Typography.Text>
        }
        return (
          <Space wrap size={[4, 4]}>
            {names.map((name) => (
              <Tag key={name} style={{ marginInlineEnd: 0 }}>
                {name}
              </Tag>
            ))}
          </Space>
        )
      },
    },
    {
      key: 'rate',
      title: 'Rate',
      align: 'right',
      render: (_, job) => formatCad(job.rate),
    },
  ]

  const invoiceColumns: TableColumnsType<ClientInvoiceRow> = [
    {
      key: 'number',
      title: 'Number',
      render: (_, invoice) => (
        <Link to={`/invoices/show/${invoice.id}`}>{invoice.invoice_number}</Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, invoice) => formatInvoiceDate(invoice.invoice_date),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, invoice) => {
        const status = invoiceStatus(invoice.invoice_status_id)
        return <ColorMotifTag motif={status?.motif}>{status?.name ?? '-'}</ColorMotifTag>
      },
    },
    {
      key: 'issuer',
      title: 'Issued by',
      render: (_, invoice) => <CompanyTag company={invoice.issuer} />,
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, invoice) => formatCad(invoice.total),
    },
  ]

  return (
    <Show
      title={client ? client.name : 'Client'}
      isLoading={isLoading}
      canDelete={false}
      canEdit={false}
      headerButtons={() =>
        client ? (
          <Space wrap>
            {invoiceModal.canCreateInvoice ? (
              <Button
                icon={<FileTextOutlined />}
                loading={invoiceModal.invoicingClientId === client.id}
                disabled={invoiceModal.isBusy}
                onClick={() => {
                  void invoiceModal.startForClient({
                    id: client.id,
                    name: client.name,
                    company_id: client.company_id,
                  })
                }}
              >
                Create invoice
              </Button>
            ) : null}
            <EditButton
              resource="clients"
              recordItemId={client.id}
              accessControl={{ enabled: true, hideIfUnauthorized: true }}
            />
          </Space>
        ) : null
      }
    >
      {client ? (
        <Row gutter={[24, 24]} style={{ maxWidth: 1400 }}>
          <Col xs={24} lg={10}>
            <Flex vertical gap={16}>
              <Card size="small" title={<SectionTitle>Client</SectionTitle>}>
                <Descriptions bordered column={1} size="small" styles={DESCRIPTION_STYLES}>
                  <Descriptions.Item label="Name">{client.name}</Descriptions.Item>
                  <Descriptions.Item label="Company">
                    <CompanyTag company={client.companies} />
                  </Descriptions.Item>
                  <Descriptions.Item label="Preferred cleaners">
                    <PreferredCleanerTags cleaners={preferredCleaners} />
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card size="small" title={<SectionTitle>Contacts</SectionTitle>}>
                {client.contacts.length === 0 ? (
                  <Typography.Text type="secondary">No contacts</Typography.Text>
                ) : (
                  <ClientContactDetails clientName={client.name} contacts={client.contacts} />
                )}
              </Card>

              <Card size="small" title={<SectionTitle>Properties</SectionTitle>}>
                {propertiesError ? (
                  <Alert type="error" showIcon message={propertiesError.message} />
                ) : !propertiesLoaded ? (
                  <Spin size="small" />
                ) : properties.length === 0 ? (
                  <Typography.Text type="secondary">No properties</Typography.Text>
                ) : (
                  <Flex vertical gap={12}>
                    {properties.map((property) => (
                      <Descriptions
                        key={property.id}
                        bordered
                        column={1}
                        size="small"
                        styles={DESCRIPTION_STYLES}
                      >
                        <Descriptions.Item label="Address">
                          <AddressLink address={property.summary_address} />
                        </Descriptions.Item>
                        <Descriptions.Item label="Property type">
                          {propertyTypeNames.get(property.property_type_id) ?? '-'}
                        </Descriptions.Item>
                        <Descriptions.Item label="Square feet">
                          {property.sqft !== null ? `${property.sqft.toLocaleString()} sq ft` : '-'}
                        </Descriptions.Item>
                        <Descriptions.Item label="Parking">
                          <span style={{ whiteSpace: 'pre-wrap' }}>
                            {property.parking_instructions?.trim()
                              ? property.parking_instructions
                              : '-'}
                          </span>
                        </Descriptions.Item>
                      </Descriptions>
                    ))}
                  </Flex>
                )}
              </Card>
            </Flex>
          </Col>

          <Col xs={24} lg={14}>
            <Flex vertical gap={16}>
              <Card
                size="small"
                title={<SectionTitle>Cleaning jobs</SectionTitle>}
                extra={
                  jobs.length > 0 ? (
                    <Link to={`/cleaning-jobs?range=all&client=${client.id}`}>
                      View in Cleaning Jobs
                    </Link>
                  ) : null
                }
              >
                {jobsQuery.error ? (
                  <Alert type="error" showIcon message={jobsQuery.error.message} />
                ) : (
                  <Table<ClientJobRow>
                    size="small"
                    rowKey="id"
                    dataSource={jobs}
                    loading={jobsQuery.isLoading}
                    columns={jobColumns}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: 'No cleaning jobs yet' }}
                    pagination={{ pageSize: 5, hideOnSinglePage: true, size: 'small' }}
                  />
                )}
              </Card>

              <Card
                size="small"
                title={<SectionTitle>Invoices</SectionTitle>}
                extra={
                  invoices.length > 0 ? (
                    <Link to={`/invoices?billTo=${client.id}&void=1`}>View in Invoices</Link>
                  ) : null
                }
              >
                {invoicesQuery.error ? (
                  <Alert type="error" showIcon message={invoicesQuery.error.message} />
                ) : (
                  <Table<ClientInvoiceRow>
                    size="small"
                    rowKey="id"
                    dataSource={invoices}
                    loading={invoicesQuery.isLoading}
                    columns={invoiceColumns}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: 'No invoices yet' }}
                    onRow={(record) =>
                      record.invoice_status_id === VOID_STATUS_ID
                        ? { style: { opacity: 0.55 } }
                        : {}
                    }
                    pagination={{ pageSize: 5, hideOnSinglePage: true, size: 'small' }}
                  />
                )}
              </Card>
            </Flex>
          </Col>
        </Row>
      ) : null}
      <ClientDoneJobsModal {...invoiceModal.doneJobsModalProps} />
      <ExistingInvoicesModal {...invoiceModal.existingInvoicesModalProps} />
    </Show>
  )
}
```

Create `src/features/clients/pages/ClientShow.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientDetail } from '@/features/clients/api/fetchClient'
import type { ClientInvoiceRow } from '@/features/clients/api/fetchClientInvoices'
import type { ClientJobRow } from '@/features/clients/api/fetchClientJobs'
import { ClientShow } from '@/features/clients/pages/ClientShow'
import { PAID_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { ClientProperty } from '@/types/db'

const useClient = vi.fn()
const useClientProperties = vi.fn()
const useClientJobs = vi.fn()
const useClientInvoices = vi.fn()
const startForClient = vi.fn()
const invoiceMock = vi.hoisted(() => ({ canCreateInvoice: false }))

vi.mock('@/features/clients/hooks/useClient', () => ({
  useClient: (id: unknown) => useClient(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: unknown) => useClientProperties(ids) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientJobs', () => ({
  useClientJobs: (id: unknown) => useClientJobs(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientInvoices', () => ({
  useClientInvoices: (id: unknown) => useClientInvoices(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientInvoiceModal', () => ({
  useClientInvoiceModal: () => ({
    canCreateInvoice: invoiceMock.canCreateInvoice,
    invoicingClientId: null,
    isBusy: false,
    startForClient,
    doneJobsModalProps: {
      open: false,
      clientName: '',
      jobs: [],
      existingInvoices: [],
      timeZone: 'UTC',
      onClose: vi.fn(),
      onCreateBlank: vi.fn(),
      onCreateForJobs: vi.fn(),
    },
    existingInvoicesModalProps: {
      invoices: null,
      onClose: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [{ id: 'pt1', name: 'House' }] } }),
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({
    title,
    headerButtons,
    children,
  }: {
    title: string
    headerButtons: () => ReactNode
    children: ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      {headerButtons()}
      {children}
    </div>
  ),
  EditButton: ({ recordItemId }: { recordItemId?: string }) => (
    <a href={`/clients/edit/${recordItemId ?? ''}`}>Edit</a>
  ),
}))

const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const CO_ID = 'b0000000-0000-0000-0000-000000000001'
const PROP_ID = 'd1000000-0000-0000-0000-000000000001'

const CLIENT: ClientDetail = {
  id: CLIENT_ID,
  name: 'Xavier Ashby',
  company_id: CO_ID,
  companies: { id: CO_ID, name: 'The Tidy Team', color_motif: 'red' },
  preferred_cleaners: [
    {
      cleaner_id: 'k1',
      cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' },
    },
  ],
  contacts: [
    {
      id: 'ct1',
      first_name: 'Zoe',
      last_name: 'Young',
      contact_no: '0400 000 002',
      messenger_link: 'https://m.me/zoe',
      whatsapp: null,
    },
  ],
}

const PROPERTY: ClientProperty = {
  id: PROP_ID,
  client_id: CLIENT_ID,
  property_type_id: 'pt1',
  sqft: 1500,
  address_line_1: '12 Maple Ridge Crescent',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: 'Park in driveway',
  summary_address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
}

const JOB: ClientJobRow = {
  id: 'j1',
  schedule: '2026-12-01T09:00:00+00:00',
  rate: 180,
  est_hours: 3,
  description: 'Deep clean',
  property_id: PROP_ID,
  cleaning_statuses: { name: 'Done', color_motif: 'green' },
  cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Deep Clean', color_motif: 'blue' } }],
  cleaning_job_assignments: [
    { cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' } },
  ],
}

const INVOICE: ClientInvoiceRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  total: 189,
  paid_amount: 189,
  invoice_status_id: PAID_STATUS_ID,
  issuer: { name: 'The Tidy Team', color_motif: 'red' },
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/clients/show/:id" element={<ClientShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  invoiceMock.canCreateInvoice = false
  useClient.mockReturnValue({ data: CLIENT, isLoading: false, error: null })
  useClientProperties.mockReturnValue({ properties: [PROPERTY], isLoaded: true, error: null })
  useClientJobs.mockReturnValue({ data: [JOB], isLoading: false, error: null })
  useClientInvoices.mockReturnValue({ data: [INVOICE], isLoading: false, error: null })
})

describe('ClientShow', () => {
  it('shows the client overview, contacts, properties, cleaning jobs and invoices', () => {
    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(useClient).toHaveBeenCalledWith(CLIENT_ID)
    expect(screen.getByRole('heading', { name: 'Xavier Ashby' })).toBeInTheDocument()
    expect(screen.getAllByText('The Tidy Team').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Amy Brown').length).toBeGreaterThan(0)

    expect(screen.getByText('Zoe Young')).toBeInTheDocument()
    expect(screen.getByText('0400 000 002')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/zoe')).toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'Open 12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA in Google Maps',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('House')).toBeInTheDocument()
    expect(screen.getByText('1,500 sq ft')).toBeInTheDocument()
    expect(screen.getByText('Park in driveway')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /Dec 2026/ })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(screen.getByText('Deep Clean')).toBeInTheDocument()
    expect(screen.getByText('$180.00')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'TT-20261201-01' })).toHaveAttribute(
      'href',
      '/invoices/show/i1',
    )
    expect(screen.getByText('Paid')).toBeInTheDocument()
    expect(screen.getByText('$189.00')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'View in Cleaning Jobs' })).toHaveAttribute(
      'href',
      `/cleaning-jobs?range=all&client=${CLIENT_ID}`,
    )
    expect(screen.getByRole('link', { name: 'View in Invoices' })).toHaveAttribute(
      'href',
      `/invoices?billTo=${CLIENT_ID}&void=1`,
    )
  })

  it('starts invoice creation for the client when authorized', async () => {
    invoiceMock.canCreateInvoice = true
    renderAt(`/clients/show/${CLIENT_ID}`)
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice' }))
    expect(startForClient).toHaveBeenCalledWith({
      id: CLIENT_ID,
      name: 'Xavier Ashby',
      company_id: CO_ID,
    })
  })

  it('hides Create invoice when the user cannot create invoices', () => {
    invoiceMock.canCreateInvoice = false
    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(screen.queryByRole('button', { name: 'Create invoice' })).toBeNull()
  })

  it('shows empty states when a client has no contacts, properties, jobs or invoices', () => {
    useClient.mockReturnValue({
      data: { ...CLIENT, preferred_cleaners: [], contacts: [] },
      isLoading: false,
      error: null,
    })
    useClientProperties.mockReturnValue({ properties: [], isLoaded: true, error: null })
    useClientJobs.mockReturnValue({ data: [], isLoading: false, error: null })
    useClientInvoices.mockReturnValue({ data: [], isLoading: false, error: null })

    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(screen.getByText('No contacts')).toBeInTheDocument()
    expect(screen.getByText('No properties')).toBeInTheDocument()
    expect(screen.getByText('No cleaning jobs yet')).toBeInTheDocument()
    expect(screen.getByText('No invoices yet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'View in Cleaning Jobs' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'View in Invoices' })).toBeNull()
  })

  it('shows ClientNotFound when the client does not exist', () => {
    useClient.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/clients/show/missing')
    expect(screen.getByText('Client not found')).toBeInTheDocument()
  })
})
```

**Gate:**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients/
```

**Expect:** `lint` and `typecheck` pass with 0 errors; `40` test files pass.

---

### Step 4. Routes and `ClientList` integration

Edit `src/features/clients/routes.tsx`:

- **Find:**

```tsx
const ClientEdit = lazy(() =>
  import('@/features/clients/pages/ClientEdit').then((m) => ({ default: m.ClientEdit })),
)

export const clientsFeature: FeatureModule = {
  resource: {
    name: 'clients',
    list: '/clients',
    create: '/clients/create',
    edit: '/clients/edit/:id',
    meta: { label: 'Clients', icon: <SolutionOutlined /> },
  },
  routes: (
    <Route path="/clients">
      <Route index element={<ClientList />} />
      <Route path="create" element={<ClientCreate />} />
      <Route path="edit/:id" element={<ClientEdit />} />
    </Route>
  ),
}
```

- **Replace with:**

```tsx
const ClientEdit = lazy(() =>
  import('@/features/clients/pages/ClientEdit').then((m) => ({ default: m.ClientEdit })),
)
const ClientShow = lazy(() =>
  import('@/features/clients/pages/ClientShow').then((m) => ({ default: m.ClientShow })),
)

export const clientsFeature: FeatureModule = {
  resource: {
    name: 'clients',
    list: '/clients',
    create: '/clients/create',
    edit: '/clients/edit/:id',
    show: '/clients/show/:id',
    meta: { label: 'Clients', icon: <SolutionOutlined /> },
  },
  routes: (
    <Route path="/clients">
      <Route index element={<ClientList />} />
      <Route path="create" element={<ClientCreate />} />
      <Route path="edit/:id" element={<ClientEdit />} />
      {/* Any signed-in role may read a client; Edit and Create invoice are hidden for a User. */}
      <Route path="show/:id" element={<ClientShow />} />
    </Route>
  ),
}
```

Create `src/features/clients/routes.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { clientsFeature } from '@/features/clients/routes'

// The pages reach the Supabase client; this suite only checks routing.
vi.mock('@/features/clients/pages/ClientList', () => ({
  ClientList: () => <h1>Clients list</h1>,
}))
vi.mock('@/features/clients/pages/ClientCreate', () => ({
  ClientCreate: () => <h1>Create client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientEdit', () => ({
  ClientEdit: () => <h1>Edit client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientShow', () => ({
  ClientShow: () => <h1>Client page</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{clientsFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}

describe('clients routes', () => {
  it('declares the resource and its list, create, edit and show paths', () => {
    expect(clientsFeature.resource).toMatchObject({
      name: 'clients',
      list: '/clients',
      create: '/clients/create',
      edit: '/clients/edit/:id',
      show: '/clients/show/:id',
      meta: { label: 'Clients' },
    })
  })

  it('opens the list, create, edit and show routes', async () => {
    const cases: [string, string][] = [
      ['/clients', 'Clients list'],
      ['/clients/create', 'Create client form'],
      ['/clients/edit/c1', 'Edit client form'],
      ['/clients/show/c1', 'Client page'],
    ]
    for (const [path, heading] of cases) {
      const { unmount } = renderAt(path)
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      unmount()
    }
  })
})
```

Edit `src/features/clients/pages/ClientList.tsx`:

- **Find:**

```tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, List } from '@refinedev/antd'
import { useCan, useList } from '@refinedev/core'
import { Alert, App, Button, Empty, Flex, Input, Select, Space, Table, type TableProps } from 'antd'
import { useNavigate } from 'react-router'
import type { ClientListRow, Company } from '@/types/db'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { useClients } from '@/features/clients/hooks/useClients'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
```

- **Replace with:**

```tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, List, ShowButton } from '@refinedev/antd'
import { useList } from '@refinedev/core'
import { Alert, Button, Empty, Flex, Input, Select, Space, Table, type TableProps } from 'antd'
import type { ClientListRow, Company } from '@/types/db'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
import { DeleteClientButton } from '@/features/clients/components/DeleteClientButton'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClientInvoiceModal } from '@/features/clients/hooks/useClientInvoiceModal'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { useClients } from '@/features/clients/hooks/useClients'
import { useClientUrlQuery } from '@/features/clients/hooks/useClientUrlQuery'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
```

- **Find:**

```tsx
export function ClientList() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
  const [pickerState, setPickerState] = useState<{
    client: ClientListRow
    jobs: InvoiceJobPrefillSource[]
    existingInvoices: ExistingJobInvoice[]
  } | null>(null)
  const [query, setQuery] = useClientUrlQuery()
```

- **Replace with:**

```tsx
export function ClientList() {
  const invoiceModal = useClientInvoiceModal()
  const [query, setQuery] = useClientUrlQuery()
```

- **Find:**

```tsx
  const applySearch = (text: string) => {
    setQuery({ ...query, search: text.trim(), page: 1 })
  }

  const handleCreateInvoice = async (clientRow: ClientListRow) => {
    if (invoicingClientId !== null || invoiceCheck.isChecking) return
    setInvoicingClientId(clientRow.id)
    try {
      const doneJobs = await fetchDoneJobsForClient(supabase, clientRow.id, clientRow.company_id)
      if (doneJobs.length === 0) {
        void navigate(
          buildCreateInvoiceUrlForClient(clientRow.id, clientRow.company_id, jobPrefillOptions),
        )
        return
      }
      const existingInvoices = await fetchInvoicesForCleaningJobs(
        supabase,
        doneJobs.map((job) => job.id),
      )
      setPickerState({ client: clientRow, jobs: doneJobs, existingInvoices })
    } catch (err) {
      const text =
        err instanceof Error && err.message !== ''
          ? err.message
          : 'Could not load cleaning jobs for client'
      void message.error(text)
    } finally {
      setInvoicingClientId(null)
    }
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
```

- **Replace with:**

```tsx
  const applySearch = (text: string) => {
    setQuery({ ...query, search: text.trim(), page: 1 })
  }

  const sortOrderFor = (key: ClientSortKey): 'ascend' | 'descend' | null =>
```

- **Find:**

```tsx
            <Table.Column<ClientListRow>
              key="actions"
              title="Actions"
              render={(_, record) => (
                <Space>
                  <EditButton hideText size="small" recordItemId={record.id} />
                  {canCreateInvoice?.can === true ? (
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.name}`}
                      loading={invoicingClientId === record.id}
                      disabled={invoicingClientId !== null || invoiceCheck.isChecking}
                      onClick={() => {
                        void handleCreateInvoice(record)
                      }}
                    />
                  ) : null}
                  <DeleteClientButton clientId={record.id} />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
      <ClientDoneJobsModal
        open={pickerState !== null}
        clientName={pickerState?.client.name ?? ''}
        jobs={pickerState?.jobs ?? []}
        existingInvoices={pickerState?.existingInvoices ?? []}
        timeZone={timeZone}
        onClose={() => {
          setPickerState(null)
        }}
        onCreateBlank={() => {
          if (!pickerState) return
          const url = buildCreateInvoiceUrlForClient(
            pickerState.client.id,
            pickerState.client.company_id,
            jobPrefillOptions,
          )
          setPickerState(null)
          void navigate(url)
        }}
        onCreateForJobs={(selectedJobs) => {
          setPickerState(null)
          const selectedIds = selectedJobs.map((job) => job.id)
          const opts = { ...jobPrefillOptions, timeZone }
          void invoiceCheck.checkAndProceed({
            cleaningJobIds: selectedIds,
            createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, opts),
            buildUrlForJobIds: (ids) =>
              buildCreateInvoiceUrlFromJobs(
                selectedJobs.filter((job) => ids.includes(job.id)),
                opts,
              ),
            jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
          })
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </List>
```

- **Replace with:**

```tsx
            <Table.Column<ClientListRow>
              key="actions"
              title="Actions"
              render={(_, record) => (
                <Space>
                  <ShowButton hideText size="small" recordItemId={record.id} />
                  <EditButton hideText size="small" recordItemId={record.id} />
                  {invoiceModal.canCreateInvoice ? (
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.name}`}
                      loading={invoiceModal.invoicingClientId === record.id}
                      disabled={invoiceModal.isBusy}
                      onClick={() => {
                        void invoiceModal.startForClient({
                          id: record.id,
                          name: record.name,
                          company_id: record.company_id,
                        })
                      }}
                    />
                  ) : null}
                  <DeleteClientButton clientId={record.id} />
                </Space>
              )}
            />
          </Table>
        </div>
      </div>
      <ClientDoneJobsModal {...invoiceModal.doneJobsModalProps} />
      <ExistingInvoicesModal {...invoiceModal.existingInvoicesModalProps} />
    </List>
```

Edit `src/features/clients/pages/ClientList.test.tsx`:

- **Find:**

```tsx
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
}))
```

- **Replace with:**

```tsx
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ShowButton: ({ recordItemId }: { recordItemId?: string }) => (
    <a href={`/clients/show/${recordItemId ?? ''}`}>show</a>
  ),
  EditButton: () => <button type="button">edit</button>,
}))
```

- **Find:**

```tsx
  it('asks for the properties of the clients on the page in one call', () => {
    renderAt('/clients')
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })
```

- **Replace with:**

```tsx
  it('asks for the properties of the clients on the page in one call', () => {
    renderAt('/clients')
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })

  it('offers a View link for each client row', () => {
    renderAt('/clients')
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByRole('link', { name: 'show' })).toHaveAttribute(
      'href',
      '/clients/show/c1',
    )
  })
```

**Gate:**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients/
```

**Expect:** `lint` and `typecheck` pass with 0 errors; `41` test files pass.

---

### Step 5. Cross-links from Cleaning Jobs and Invoices

Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:

- **Find:**

```tsx
          // TODO: link to the view client page instead of the clients list once that page exists.
          render={(value: string) => (
            <Link to={`/clients?q=${encodeURIComponent(value)}`}>{value}</Link>
          )}
```

- **Replace with:**

```tsx
          render={(value: string, record) => (
            <Link to={`/clients/show/${record.client_id}`}>{value}</Link>
          )}
```

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

- **Find:**

```tsx
describe('CleaningJobList client link', () => {
  it('opens the clients list searched for the client name', () => {
    renderList()
    const link = screen.getByRole('link', { name: 'Xavier Ashby' })
    expect(link).toHaveAttribute('href', '/clients?q=Xavier%20Ashby')
  })
})
```

- **Replace with:**

```tsx
describe('CleaningJobList client link', () => {
  it('opens the view client page for the client', () => {
    renderList()
    const link = screen.getByRole('link', { name: 'Xavier Ashby' })
    expect(link).toHaveAttribute('href', '/clients/show/c1')
  })
})
```

Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:

- **Find:**

```tsx
                      <FieldItem label="Client" gap={2}>
                        <Typography.Text style={{ overflowWrap: 'anywhere' }}>
                          {job?.clients?.name ?? '-'}
                        </Typography.Text>
                      </FieldItem>
```

- **Replace with:**

```tsx
                      <FieldItem label="Client" gap={2}>
                        {job?.clients?.name ? (
                          <Link
                            to={`/clients/show/${job.client_id}`}
                            style={{ overflowWrap: 'anywhere' }}
                          >
                            {job.clients.name}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </FieldItem>
```

Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:

- **Find:**

```tsx
  it('shows the overview summary, stepper, client, and rate in CAD', () => {
    renderShow()
    expect(screen.getByText('Xavier Ashby')).toBeInTheDocument()
```

- **Replace with:**

```tsx
  it('shows the overview summary, stepper, client link, and rate in CAD', () => {
    renderShow()
    expect(screen.getByRole('link', { name: 'Xavier Ashby' })).toHaveAttribute(
      'href',
      `/clients/show/${CLIENT_ID}`,
    )
```

Edit `src/features/invoices/pages/InvoiceShow.tsx`:

- **Find:**

```tsx
                <Descriptions.Item label="Bill to">
                  <BillToName name={invoice.clients?.name ?? invoice.bill_to_company?.name} />
                </Descriptions.Item>
```

- **Replace with:**

```tsx
                <Descriptions.Item label="Bill to">
                  {invoice.client_id && invoice.clients?.name ? (
                    <Link to={`/clients/show/${invoice.client_id}`}>
                      <BillToName name={invoice.clients.name} />
                    </Link>
                  ) : (
                    <BillToName name={invoice.clients?.name ?? invoice.bill_to_company?.name} />
                  )}
                </Descriptions.Item>
```

Edit `src/features/invoices/pages/InvoiceShow.test.tsx`:

- **Find:**

```tsx
  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
```

- **Replace with:**

```tsx
  it('links Bill to to the client view page when billed to a client', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        client_id: 'c1',
        bill_to_company_id: null,
        bill_to_company: null,
        clients: { name: 'Xavier Ashby' },
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('link', { name: 'Xavier Ashby' })).toHaveAttribute(
      'href',
      '/clients/show/c1',
    )
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
```

**Gate:**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/ src/features/invoices/
```

**Expect:** `lint` and `typecheck` pass with 0 errors; all `cleaning-jobs` and `invoices` tests pass.

---

### Step 6. End-user docs (`docs-site`) and screenshot capture

Edit `e2e/docs/screenshots.docs.ts`:

- **Find:**

```ts
    await page.goto('/clients')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '22-clients-list.png')

    await page.goto('/clients/edit/d0000000-0000-0000-0000-000000000002')
```

- **Replace with:**

```ts
    await page.goto('/clients')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '22-clients-list.png')

    await page.goto('/clients/show/e1000000-0000-0000-0000-000000000002')
    await expect(page.getByRole('heading', { name: 'Drew Stanhope' })).toBeVisible()
    await expect(
      page.getByText('21536 Silverton Boulevard, Spruce Grove, AB, T7T 3Y9, CA'),
    ).toBeVisible()
    await snap(page, '31-client-show.png')

    await page.goto('/clients/edit/d0000000-0000-0000-0000-000000000002')
```

Edit `docs-site/src/content/docs/clients-cleaners-companies/clients.md`:

- **Find:**

```markdown
- **Search & filter:** Search clients by name, filter by **Company**, and sort by **Name** or **Company**.
- **Row details:** Shows the client's company tag, contacts (with clickable phone, Messenger, and WhatsApp icons), property addresses (with Google Maps links), and preferred cleaners.
- **Create invoice shortcut:** Click the **Create invoice** icon on a client row to select from that client's uninvoiced **Done** jobs and jump straight to `/invoices/create`.

## Creating a client (`/clients/create`)
```

- **Replace with:**

```markdown
- **Search & filter:** Search clients by name, filter by **Company**, and sort by **Name** or **Company**.
- **Row details:** Shows the client's company tag, contacts (with clickable phone, Messenger, and WhatsApp icons), property addresses (with Google Maps links), and preferred cleaners.
- **Actions:** Click the **View** (eye) icon to open the read-only client profile (`/clients/show/<id>`), or (as an Admin) click **Edit** or **Create invoice** to select from that client's uninvoiced **Done** jobs and jump straight to `/invoices/create`.

## Viewing a client (`/clients/show/<id>`)

![View client page](../../../assets/screenshots/31-client-show.png)

Every role (`User`, `Admin`, and `Super Admin`) can open a client's read-only View page from the **View** (eye) icon in **Clients**, or by clicking the client's name on **Cleaning Jobs** or on an **Invoice** Show page:

- **Client, Contacts & Properties:** Shows the client's **Company** tag, **Preferred cleaners**, all **Contacts** (with clickable phone, Messenger, and WhatsApp icons), and every **Property** with its Google Maps address link, **Property type**, **Square feet**, and **Parking** instructions.
- **Cleaning jobs:** Lists the client's cleaning jobs newest first (5 per page), each linking to its Job Show page, plus a **View in Cleaning Jobs** link pre-filtered to that client.
- **Invoices:** Lists invoices billed directly to the client newest first (5 per page, with voided invoices dimmed), each linking to its Invoice Show page, plus a **View in Invoices** link pre-filtered to that client.
- **Header actions (Admin / Super Admin):** Click **Create invoice** to bill the client's Done jobs, or **Edit** to update the client. These buttons are hidden for `User` accounts.

## Creating a client (`/clients/create`)
```

Edit `docs-site/src/content/docs/cleaning-jobs/jobs-list-and-filters.md`:

- **Find:**

```markdown
- **Client name:** Opens the **Clients** list filtered to that client.
```

- **Replace with:**

```markdown
- **Client name:** Opens the client's read-only [View page](/clients-cleaners-companies/clients/) (`/clients/show/<id>`).
```

Edit `docs-site/src/content/docs/invoices/creating-invoices.md`:

- **Find:**

```markdown
3. **From the Clients list:** Click the **Create invoice** icon on a client row to pick from that client's uninvoiced **Done** jobs (or start a blank invoice for that client if none exist).
```

- **Replace with:**

```markdown
3. **From a Client:** Click the **Create invoice** icon on a client row in **Clients** (or **Create invoice** on their [View page](/clients-cleaners-companies/clients/)) to pick from that client's uninvoiced **Done** jobs (or start a blank invoice for that client if none exist).
```

**Gate** (requires the local Supabase stack running via `pnpm db:start`):

```bash
pnpm docs:screenshots && pnpm docs:build
```

**Expect:** `e2e/docs/screenshots.docs.ts` passes, creating `docs-site/src/assets/screenshots/31-client-show.png` and refreshing `docs-site/src/assets/screenshots/22-clients-list.png`; `pnpm docs:build` completes with 0 errors.

---

### Step 7. Full verification & formatting check

```bash
pnpm exec prettier --check \
  src/features/clients/utils/clientKeys.ts \
  src/features/clients/utils/clientKeys.test.ts \
  src/features/clients/api/fetchClient.ts \
  src/features/clients/api/fetchClient.test.ts \
  src/features/clients/api/fetchClientJobs.ts \
  src/features/clients/api/fetchClientJobs.test.ts \
  src/features/clients/api/fetchClientInvoices.ts \
  src/features/clients/api/fetchClientInvoices.test.ts \
  src/features/clients/hooks/useClient.ts \
  src/features/clients/hooks/useClient.test.tsx \
  src/features/clients/hooks/useClientJobs.ts \
  src/features/clients/hooks/useClientJobs.test.tsx \
  src/features/clients/hooks/useClientInvoices.ts \
  src/features/clients/hooks/useClientInvoices.test.tsx \
  src/features/clients/hooks/useClientInvoiceModal.ts \
  src/features/clients/hooks/useClientInvoiceModal.test.tsx \
  src/features/clients/components/ClientNotFound.tsx \
  src/features/clients/components/ClientNotFound.test.tsx \
  src/features/clients/pages/ClientShow.tsx \
  src/features/clients/pages/ClientShow.test.tsx \
  src/features/clients/pages/ClientList.tsx \
  src/features/clients/pages/ClientList.test.tsx \
  src/features/clients/routes.tsx \
  src/features/clients/routes.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobShow.tsx \
  src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx \
  src/features/invoices/pages/InvoiceShow.tsx \
  src/features/invoices/pages/InvoiceShow.test.tsx \
  e2e/docs/screenshots.docs.ts \
  docs-site/src/content/docs/clients-cleaners-companies/clients.md \
  docs-site/src/content/docs/cleaning-jobs/jobs-list-and-filters.md \
  docs-site/src/content/docs/invoices/creating-invoices.md
pnpm lint && pnpm typecheck && pnpm build && pnpm docs:build
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

**Expect:** Prettier reports all matched files use Prettier code style; `lint`, `typecheck`, `build`, `docs:build`, and the full Vitest suite pass with 0 errors.

_(Optional manual browser check with `pnpm db:start && pnpm dev`)_:

1. Sign in as Admin -> `/clients` -> click the eye (`ShowButton`) on a seeded client -> `/clients/show/<id>` renders Name, Company pill, Preferred cleaners, Contacts, Properties (with Google Maps link, type, square feet, parking), Cleaning jobs (linking to `/cleaning-jobs/show/:id`), Invoices (linking to `/invoices/show/:id`), and both `Create invoice` and `Edit` in the header.
2. Sign in as User (`user@example.com`) -> open the same `/clients/show/<id>` -> page loads in full read-only mode, and neither `Create invoice` nor `Edit` appears in the header.
3. Open `/clients/show/00000000-0000-0000-0000-000000000000` -> shows `Client not found` with `Back to clients`.

---

## Rollback

```bash
git switch main && git branch -D feat/T3C-F127-View-Client
```

If already committed on the branch, revert the commits in reverse order (`git revert <commit>`). No database migration or seed file is modified.

## Conventional commits

- **Branch:** `feat/T3C-F127-View-Client`
- **PR title:** `feat(web): add view client page`

1. `feat(web): add client detail, jobs and invoices queries`
   - Files: `src/features/clients/utils/clientKeys.ts`, `src/features/clients/api/fetchClient.ts`, `src/features/clients/api/fetchClientJobs.ts`, `src/features/clients/api/fetchClientInvoices.ts`, `src/features/clients/hooks/useClient.ts`, `src/features/clients/hooks/useClientJobs.ts`, `src/features/clients/hooks/useClientInvoices.ts`, `src/features/clients/hooks/useClientInvoiceModal.ts`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
2. `test(web): add tests for client detail queries and hooks`
   - Files: `src/features/clients/utils/clientKeys.test.ts`, `src/features/clients/api/fetchClient.test.ts`, `src/features/clients/api/fetchClientJobs.test.ts`, `src/features/clients/api/fetchClientInvoices.test.ts`, `src/features/clients/hooks/useClient.test.tsx`, `src/features/clients/hooks/useClientJobs.test.tsx`, `src/features/clients/hooks/useClientInvoices.test.tsx`, `src/features/clients/hooks/useClientInvoiceModal.test.tsx`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
3. `feat(web): add ClientShow page and wire routes and ClientList`
   - Files: `src/features/clients/components/ClientNotFound.tsx`, `src/features/clients/pages/ClientShow.tsx`, `src/features/clients/routes.tsx`, `src/features/clients/pages/ClientList.tsx`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
4. `test(web): add tests for ClientShow, ClientNotFound and routes`
   - Files: `src/features/clients/components/ClientNotFound.test.tsx`, `src/features/clients/pages/ClientShow.test.tsx`, `src/features/clients/routes.test.tsx`, `src/features/clients/pages/ClientList.test.tsx`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
5. `feat(web): link client names in cleaning jobs and invoices to ClientShow`
   - Files: `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/invoices/pages/InvoiceShow.tsx`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
6. `test(web): update cleaning job and invoice tests for client show links`
   - Files: `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/invoices/pages/InvoiceShow.test.tsx`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
7. `test(e2e): capture View Client screenshot in docs generator`
   - Files: `e2e/docs/screenshots.docs.ts`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
8. `docs(user-guide): document View Client page and cross-links`
   - Files: `docs-site/src/content/docs/clients-cleaners-companies/clients.md`, `docs-site/src/content/docs/cleaning-jobs/jobs-list-and-filters.md`, `docs-site/src/content/docs/invoices/creating-invoices.md`, `docs-site/src/assets/screenshots/22-clients-list.png`, `docs-site/src/assets/screenshots/31-client-show.png`
   - Footer: `Refs: T3C-F127` + `Co-Authored-By: <model>`
