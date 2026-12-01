# T3C-F44 Make the Cleaning Jobs Address column a Google Maps link

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

## Why

Source: ticket T3C-F44, Cleaning Jobs, "Property Address", Medium.

> As operations, I want to click a job's address in the Cleaning Jobs screen to see it in Google Maps, so I can see where the job is.

Acceptance criteria:

1. The Address column shows the property address on one line (already true).
2. The address looks clickable before any click: link colour, underline always visible (not only on hover), pointer cursor, darker colour on hover, visible keyboard focus ring.
3. Clicking it opens `https://www.google.com/maps/search/?api=1&query=<url-encoded address>` in a new tab with `rel="noopener noreferrer"`.
4. The link has an accessible name (`Open <address> in Google Maps`) and works with the keyboard.
5. A job with no address shows "No address" in muted plain text, with no link styling and no click action.
6. Clicking the address opens the map only; it triggers no row action.

## Facts (verified 2026-12-01)

1. Branch `main`, working tree clean. Feature folder: `src/features/cleaning-jobs/`. The list page is `src/features/cleaning-jobs/pages/CleaningJobList.tsx`; its test is `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`.
2. The address is already built in the database. `get_complete_address_for_property_id` (`supabase/migrations/0028_cleaning_job_rpc.sql`, lines 5 to 21) returns `concat_ws(', ', address_line_1, address_line_2, city, province_state, postal_code, country_code)`, so empty parts are already skipped. It returns `null` when the property is missing or unreadable. `CleaningJobListRow.address` is therefore `string | null`. **No migration and no TypeScript type change is needed.**
3. `CleaningJobList.tsx` line 32 is `import { CompanyTag } from '@/shared/company/CompanyTag'`. Lines 183 to 187 are the Address column:

   ```tsx
           <Table.Column<CleaningJobListRow>
             title="Address"
             dataIndex="address"
             render={(value: string | null) => value ?? '-'}
           />
   ```

4. The `<Table>` in `CleaningJobList.tsx` has no `onRow`, so rows are not clickable today. The link still stops click propagation so it stays safe if rows become clickable later.
5. `CleaningJobList.test.tsx`: the `job()` helper (line 40 onward) sets `address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA'`. The test `'shows a job with its cleaners, types, date in the chosen zone and rate in CAD'` starts at line 85 (`it('shows a job with its cleaners, ...`). A `beforeEach` resets `useCleaningJobs` to one `job()` row. No existing test asserts the old `-` placeholder for an address.
6. `src/shared/` holds code used by two or more features (`src/shared/company/CompanyTag.tsx` with its test beside it is the model). `src/shared/maps/` does not exist yet. T3C-F46 will reuse the URL helper for its "Preview in Google Maps" button, which is why the helper goes in `src/shared/`.
7. antd `^5.29.3`. `Typography.Link` accepts the anchor props (`href`, `target`, `rel`, `onClick`) and the `underline` prop. With `underline`, antd wraps the text in a `<u>` element. antd gives links the link colour, a darker hover colour, a pointer cursor and a keyboard focus ring by default.
8. Scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test` (vitest run), `pnpm exec prettier --check <files>`.

## Decisions already made (do not reopen)

- The link is a plain `https://www.google.com/maps/search/?api=1&query=...` URL. No API key, no embedded map, no geocoding, no new dependency.
- The URL helper returns `null` for a missing or blank address, and the component falls back to "No address".
- The helper and the component live in `src/shared/maps/`.
- No e2e test (the suite stays small; this is covered by vitest).
- No README or `docs/architecture/` change: no script, layout or setup step changes, and this is not a major architectural change.

**Open question (does not block):** should the Show and Create screens also use `AddressLink`? Out of scope for now.

## Out of scope

- Embedded or interactive maps, directions, latitude and longitude storage, Google Maps API keys.
- The address link on any screen other than the Cleaning Jobs list.
- The F46 "Preview in Google Maps" button (it will import `googleMapsSearchUrl` from this plan's helper).
- Any change to `get_complete_address_for_property_id`.

## Steps

### Phase 1: shared helper and link component

#### Step 0: baseline

Create the feature branch and confirm a clean start.

```bash
git switch -c feat/T3C-F44-Property-Address-Maps-Link
git status --short
```

**Expect:** no output from `git status --short` (clean tree). If `.claude/plans/T3C-F44-Property-Address-Maps-Link.md` shows as untracked, that is fine.

#### Step 1: create the URL helper

Create `src/shared/maps/googleMapsUrl.ts` with exactly this content:

```ts
const GOOGLE_MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query='

/**
 * Link that opens Google Maps on the given address. Returns null when the address is missing or
 * blank, so callers can show "No address" instead of a dead link.
 */
export function googleMapsSearchUrl(address: string | null | undefined): string | null {
  const trimmed = address?.trim()
  if (!trimmed) return null
  return `${GOOGLE_MAPS_SEARCH}${encodeURIComponent(trimmed)}`
}
```

#### Step 2: create the helper test

Create `src/shared/maps/googleMapsUrl.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

describe('googleMapsSearchUrl', () => {
  it('builds a Google Maps search link with the address URL-encoded', () => {
    expect(googleMapsSearchUrl('12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA')).toBe(
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('encodes characters that would break the query string', () => {
    expect(googleMapsSearchUrl('Unit 4 & 5, #12')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Unit%204%20%26%205%2C%20%2312',
    )
  })

  it('trims the address before encoding it', () => {
    expect(googleMapsSearchUrl('  1 Main St  ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St',
    )
  })

  it('returns null for a missing or blank address', () => {
    expect(googleMapsSearchUrl(null)).toBeNull()
    expect(googleMapsSearchUrl(undefined)).toBeNull()
    expect(googleMapsSearchUrl('')).toBeNull()
    expect(googleMapsSearchUrl('   ')).toBeNull()
  })
})
```

#### Step 3: create the link component

Create `src/shared/maps/AddressLink.tsx` with exactly this content:

```tsx
import { Typography } from 'antd'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

interface Props {
  address: string | null | undefined
}

/**
 * A property address that opens in Google Maps in a new tab. It looks like a link (link colour,
 * always underlined) so people can tell it is clickable. With no address it shows "No address" as
 * plain muted text.
 */
export function AddressLink({ address }: Props) {
  const href = googleMapsSearchUrl(address)
  if (!href || !address) return <Typography.Text type="secondary">No address</Typography.Text>
  return (
    <Typography.Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      underline
      aria-label={`Open ${address} in Google Maps`}
      onClick={(event) => {
        // Opening the map must never also trigger a row action.
        event.stopPropagation()
      }}
    >
      {address}
    </Typography.Link>
  )
}
```

#### Step 4: create the component test

Create `src/shared/maps/AddressLink.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AddressLink } from '@/shared/maps/AddressLink'

const ADDRESS = '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA'

describe('AddressLink', () => {
  it('links the address to Google Maps in a new tab, safely', () => {
    render(<AddressLink address={ADDRESS} />)
    const link = screen.getByRole('link', { name: `Open ${ADDRESS} in Google Maps` })
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('underlines the address all the time so it looks clickable', () => {
    render(<AddressLink address={ADDRESS} />)
    expect(screen.getByText(ADDRESS).tagName).toBe('U')
  })

  it('does not let the click reach a parent, such as a table row', async () => {
    const onParentClick = vi.fn()
    render(
      <div onClick={onParentClick}>
        <AddressLink address={ADDRESS} />
      </div>,
    )
    await userEvent.click(screen.getByRole('link'))
    expect(onParentClick).not.toHaveBeenCalled()
  })

  it.each([null, undefined, '', '   '])('shows No address, not a link, for %j', (address) => {
    render(<AddressLink address={address} />)
    expect(screen.getByText('No address')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
```

**Gate (phase 1):**

```bash
pnpm vitest run src/shared/maps
```

**Expect:** 2 test files passed, 9 tests passed (4 in `googleMapsUrl.test.ts`, 5 in `AddressLink.test.tsx`), 0 failed.

```bash
pnpm exec eslint src/shared/maps && pnpm exec prettier --check src/shared/maps && pnpm typecheck
```

**Expect:** no ESLint output, Prettier says `All matched files use Prettier code style!`, `tsc -b` exits 0 with no errors. If Prettier reports a file, run `pnpm exec prettier --write <that file under src/shared/maps>` and re-run; touch no other file.

**Commit 1** (see Conventional commits).

### Phase 2: use it in the list

#### Step 5: import the component

In `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, find:

```tsx
import { CompanyTag } from '@/shared/company/CompanyTag'
```

Replace with:

```tsx
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
```

#### Step 6: render the Address column with it

In the same file, find:

```tsx
          title="Address"
          dataIndex="address"
          render={(value: string | null) => value ?? '-'}
```

Replace with:

```tsx
          title="Address"
          dataIndex="address"
          render={(value: string | null) => <AddressLink address={value} />}
```

(The `Notes` column below has a similar `render` line; only the one under `title="Address"` changes.)

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

**Expect:** the file passes with 0 failed (the existing tests are unaffected; the new tests come in Step 7).

**Commit 2.**

#### Step 7: add the list tests

In `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, find the line:

```tsx
  it('shows a job with its cleaners, types, date in the chosen zone and rate in CAD', () => {
```

Insert this block **immediately before** it (keep a blank line between the blocks):

```tsx
  it('shows the address as a link that opens Google Maps in a new tab', () => {
    render(<CleaningJobList />)
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    const link = within(row).getByRole('link', { name: /Open .* in Google Maps/ })
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=12%20Maple%20Ridge%20Crescent%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows No address, not a link, when the job has no address', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ address: null })], total: 1 },
      isFetching: false,
      error: null,
    })
    render(<CleaningJobList />)
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('No address')).toBeInTheDocument()
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
  })

```

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

**Expect:** the file passes, 2 more tests than before, 0 failed.

**Commit 3.**

### Phase 3: full checks

#### Step 8: lint, types, formatting and the whole unit suite

```bash
pnpm lint && pnpm typecheck && pnpm test
```

**Expect:** ESLint clean, `tsc -b` exits 0, vitest reports 0 failed.

```bash
pnpm exec prettier --check src/shared/maps src/features/cleaning-jobs/pages/CleaningJobList.tsx src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

**Expect:** `All matched files use Prettier code style!`. If one of these files is reported, run `pnpm exec prettier --write` on that file only.

#### Step 9: look at it (manual, does not gate the commits)

```bash
pnpm db:start && pnpm dev
```

Open `/cleaning-jobs` and check:

- Each address is blue, underlined, and shows a pointer cursor on hover.
- Tab to an address: a focus ring shows.
- Click: Google Maps opens in a new tab on that address; the list tab stays put.

**Expect:** all three hold. Report any miss; do not restyle on your own.

## Rollback

Nothing is stored and no migration runs, so rollback is code only:

```bash
git switch main
git branch -D feat/T3C-F44-Property-Address-Maps-Link
```

(Only if the branch was never pushed. If pushed, `git revert` the three commits instead.)

## Conventional commits

Branch: `feat/T3C-F44-Property-Address-Maps-Link`

1. `feat(web): link property addresses to Google Maps`
   Stage: `src/shared/maps/googleMapsUrl.ts`, `src/shared/maps/googleMapsUrl.test.ts`, `src/shared/maps/AddressLink.tsx`, `src/shared/maps/AddressLink.test.tsx`
   Body: `Shared so the new client form can reuse the URL builder.`
   Footer: `Refs: T3C-F44`, then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
2. `feat(web): make the Cleaning Jobs address open Google Maps`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobList.tsx`
   Footer: `Refs: T3C-F44`, then the `Co-Authored-By` line.
3. `test(web): cover the Cleaning Jobs address link`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`
   Footer: `Refs: T3C-F44`, then the `Co-Authored-By` line.
4. `docs(plans): add the T3C-F44 plan`
   Stage: `.claude/plans/T3C-F44-Property-Address-Maps-Link.md`
   Footer: `Refs: T3C-F44`, then the `Co-Authored-By` line.

Commit 2 passes the existing tests on its own, so every commit leaves the suites green.

PR title: `feat(web): link Cleaning Jobs addresses to Google Maps`
