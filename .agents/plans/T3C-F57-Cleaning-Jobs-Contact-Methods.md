# T3C-F57 Cleaning Jobs list: a Contact column with the contact number, WhatsApp and Messenger

> **Status: DRAFT (2026-12-05).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Depends on:** `T3C-F36-Cleaning-Jobs-List-Contact-Columns.md` (`get_cleaning_jobs` returns `contact_no`, `whatsapp` and `messenger_link`, and `CleaningJobListRow` types them as `string | null`) and, through it, `T3C-B34-New-Contact-Fields.md`. Both must be merged first. Step 0 checks this.

## User story

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-F57 | Frontend | Cleaning Jobs - Contact Methods | Medium | Not Started | T3C-B34, T3C-F36 | 3 |

As a dispatcher, I want a "Contact" column on the Cleaning Jobs list that shows the job's contact number, WhatsApp and Messenger, so that I can reach the contact for a job straight from the list without opening it.

**Scope (Cleaning Jobs list, `CleaningJobList`):** a new column titled **Contact**. Each cell is multi-line text. Only the lines the job's contact has are shown, in this order:

```
Contact No: <contact_no>
WhatsApp: <whatsapp>
Messenger: <messenger_link>
```

A job with no contact, or a contact with none of the three, shows an empty cell. The values come from the F36 columns; no extra request is made per row.

**Acceptance criteria (QA):**
1. The Cleaning Jobs list has a **Contact** column.
2. A job whose contact has all three shows three lines, in the order Contact No, WhatsApp, Messenger. Each line has its label and value.
3. A line is left out when that value is missing or blank. For example, a contact with only a number shows only `Contact No: ...`. There is no empty label and no "null" or "undefined".
4. A job with no contact, or a contact with none of the three, shows an empty cell.
5. The values are those of the contact on that job, not of the client's other contacts.
6. Line breaks show in the cell. A long Messenger link wraps and does not widen the table.
7. Paging, sorting, filters, search and the URL state work as before. The column can be dragged like the others, and its place is saved in the browser with the others.
8. Existing jobs, whose contacts have no Messenger or WhatsApp, list normally.
9. `pnpm test:all` is green.

## Why

- A dispatcher has to open each job to find out how to reach its contact. F36 made the list return the three values; this story shows them.

## Facts (verified 2026-12-05)

1. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` builds every column in one `useMemo` named `columns` (line 243), typed `Record<ColumnKey | 'actions', ReactElement>`, and renders `{order.map((key) => columns[key])}` inside the table. The order comes from `useColumnOrder()` (line 151).
2. `src/features/cleaning-jobs/utils/columnOrder.ts` lines 2 to 15: `DEFAULT_COLUMN_ORDER` is `'assignee', 'company', 'status', 'schedule', 'client', 'address', 'cleaning_type', 'pets', 'notes', 'feedback', 'rating', 'rate'` (`as const`), and `type ColumnKey` is derived from it. Adding a key there makes TypeScript require a matching entry in `columns`. `parseColumnOrder` appends any key missing from a saved order at the end, in default order, so a user who has a saved order sees the new column last (just before Actions) until they drag it.
3. Every column starts with `<Table.Column<CleaningJobListRow> key="..." title="..." ... {...headerCell('...')} />`. `headerCell` marks the header as draggable. The Client column is `client:` (lines 345 to 358) and the next entry is `address:` (line 359). The Pets column (lines 404 to 415) is the model for a plain-text column: `width={180}` and `render={(value) => <span style={{ whiteSpace: 'pre-wrap' }}>{value ?? '-'}</span>}`.
4. `src/types/db.ts` `CleaningJobListRow` has, after F36, `contact_no`, `whatsapp` and `messenger_link`, each `string | null`.
5. `pages/CleaningJobList.test.tsx`: the `job()` helper (line 106) builds a full row (after F36 it has `contact_no: null`, `whatsapp: null`, `messenger_link: null`). The test `shows every column, in order` (line 173) lists the headers: `'Assignee', 'Company', 'Status', 'Scheduled Date', 'Client Name', 'Address', 'Cleaning Type', 'Pets', 'Notes', 'Feedback', 'Rating', 'Rate (CAD)', 'Actions'`. Tests set the rows with `useCleaningJobs.mockReturnValue({ data: { rows: [job()], total: 1 }, isFetching: false, error: null })` (in `beforeEach`), and find a row with `screen.getByRole('row', { name: /Xavier Ashby/ })` and `within(row)`.
6. `utils/columnOrder.test.ts` and `hooks/useColumnOrder.test.tsx` use `DEFAULT_COLUMN_ORDER` itself, not a fixed list, so adding a key does not break them.
7. `e2e/cleaning-jobs.spec.ts` reads the Status cell with `td:nth-child(3)` (assignee, company, status). A Contact column placed after Client does not move it.
8. A `src/features/<feature>/utils/` file holds a pure helper and its test next to it (AGENTS.md).

## Decisions already made (do not reopen)

- The new column key is `contact`, placed **right after `client`** in `DEFAULT_COLUMN_ORDER` (Client Name, Contact, Address).
- Each line is its own `<div>` inside the cell. The cell has `width={220}`, and each line has `overflowWrap: 'anywhere'` so a long link wraps.
- A job with nothing to show renders nothing (an empty cell). This follows the story; the Pets column shows `-` instead, and the Contact column deliberately does not.
- The lines are built by a small pure helper `contactMethodLines` in a new `utils/contactMethods.ts` with its own test. A value is trimmed, and a missing or blank value is skipped.
- The column is not sortable, filterable or searchable, and its values are plain text, not links.
- A user with a saved column order sees the column at the end, before Actions, until they drag it. This is the existing behaviour of `parseColumnOrder` and is not changed.
- No new `docs/architecture` file.

**Open questions (do not block):**
1. Should the values become links (`tel:`, `https://wa.me/...`, the Messenger link)? Not now.
2. Should the search box match these values? Not now (see F36).

## Out of scope

- The backend (T3C-F36) and the contact forms, job forms, show page and Contacts list (T3C-F35).
- Sorting, filtering or searching on the column.
- Links, copy buttons, or formatting a phone number.
- Changing the saved-order behaviour.

## Steps

### Step 0: Baseline

Gate:

```bash
git checkout -b feat/T3C-F57-Cleaning-Jobs-Contact-Methods && grep -c "messenger_link" src/types/db.ts && grep -c "contact_no: null" src/features/cleaning-jobs/pages/CleaningJobList.test.tsx && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs
```

Expect: both greps print `1` or more (F36 is merged: the row type and the test fixture have the three columns). Typecheck and vitest pass. If either grep prints `0`, **stop and report**.

### Step 1: The helper (new files, full content)

Create `src/features/cleaning-jobs/utils/contactMethods.ts`:

```ts
/** The three ways to reach a job's contact, as the list returns them. */
interface ContactMethods {
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
}

/**
 * The lines of the Contact column: "Contact No: ...", "WhatsApp: ..." and "Messenger: ...", in that
 * order. A value that is missing or blank is left out, so a job with none returns an empty list.
 */
export function contactMethodLines(methods: ContactMethods): string[] {
  const entries: [string, string | null][] = [
    ['Contact No', methods.contact_no],
    ['WhatsApp', methods.whatsapp],
    ['Messenger', methods.messenger_link],
  ]
  return entries.flatMap(([label, value]) => {
    const text = value?.trim() ?? ''
    return text === '' ? [] : [`${label}: ${text}`]
  })
}
```

Create `src/features/cleaning-jobs/utils/contactMethods.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { contactMethodLines } from '@/features/cleaning-jobs/utils/contactMethods'

describe('contactMethodLines', () => {
  it('returns the number, WhatsApp and Messenger, in that order', () => {
    expect(
      contactMethodLines({
        contact_no: '780-555-0100',
        whatsapp: '+61 400 000 000',
        messenger_link: 'https://m.me/ada',
      }),
    ).toEqual([
      'Contact No: 780-555-0100',
      'WhatsApp: +61 400 000 000',
      'Messenger: https://m.me/ada',
    ])
  })

  it('leaves out a missing value', () => {
    expect(
      contactMethodLines({ contact_no: '780-555-0100', whatsapp: null, messenger_link: null }),
    ).toEqual(['Contact No: 780-555-0100'])
    expect(
      contactMethodLines({ contact_no: null, whatsapp: '+61 400 000 000', messenger_link: null }),
    ).toEqual(['WhatsApp: +61 400 000 000'])
  })

  it('leaves out a blank value and trims the others', () => {
    expect(
      contactMethodLines({ contact_no: '  ', whatsapp: ' +61 400 000 000 ', messenger_link: '' }),
    ).toEqual(['WhatsApp: +61 400 000 000'])
  })

  it('returns no lines when there is nothing to show', () => {
    expect(contactMethodLines({ contact_no: null, whatsapp: null, messenger_link: null })).toEqual(
      [],
    )
  })
})
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/utils/contactMethods.ts src/features/cleaning-jobs/utils/contactMethods.test.ts && pnpm exec vitest run src/features/cleaning-jobs/utils/contactMethods.test.ts && pnpm exec eslint src/features/cleaning-jobs/utils/contactMethods.ts src/features/cleaning-jobs/utils/contactMethods.test.ts
```

Expect: 4 tests pass; eslint prints nothing.

### Step 2: The column

**2a.** Edit `src/features/cleaning-jobs/utils/columnOrder.ts`. Find:

```ts
  'client',
  'address',
```

Replace with:

```ts
  'client',
  'contact',
  'address',
```

After this edit `pnpm typecheck` fails with `Property 'contact' is missing in type ...` in `CleaningJobList.tsx`. That is expected; 2b fixes it.

**2b.** Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`. Two pairs.

Pair 1 (the import). Find:

```tsx
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
```

Replace with:

```tsx
import { contactMethodLines } from '@/features/cleaning-jobs/utils/contactMethods'
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
```

Pair 2 (the column, between Client Name and Address). Find:

```tsx
      address: (
        <Table.Column<CleaningJobListRow>
          key="address"
```

Replace with:

```tsx
      contact: (
        <Table.Column<CleaningJobListRow>
          key="contact"
          title="Contact"
          width={220}
          {...headerCell('contact')}
          // One line per way to reach the job's contact; a job with none shows an empty cell.
          render={(_, record) =>
            contactMethodLines(record).map((line) => (
              <div key={line} style={{ overflowWrap: 'anywhere' }}>
                {line}
              </div>
            ))
          }
        />
      ),
      address: (
        <Table.Column<CleaningJobListRow>
          key="address"
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/utils/columnOrder.ts src/features/cleaning-jobs/pages/CleaningJobList.tsx && pnpm typecheck && pnpm exec eslint src/features/cleaning-jobs/utils/columnOrder.ts src/features/cleaning-jobs/pages/CleaningJobList.tsx && pnpm exec vitest run src/features/cleaning-jobs/utils/columnOrder.test.ts src/features/cleaning-jobs/hooks/useColumnOrder.test.tsx
```

Expect: typecheck passes; eslint prints nothing; the column-order tests pass. (`CleaningJobList.test.tsx` now fails on its header-order test until Step 3; do not run it yet.)

### Step 3: Tests for the column

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Two pairs.

Pair 1 (the header order). Find:

```tsx
      'Client Name',
      'Address',
      'Cleaning Type',
      'Pets',
```

Replace with:

```tsx
      'Client Name',
      'Contact',
      'Address',
      'Cleaning Type',
      'Pets',
```

Pair 2 (new tests). Find:

```tsx
  it('shows the address as a link that opens Google Maps in a new tab', () => {
```

Replace with:

```tsx
  it("shows the job's contact number, WhatsApp and Messenger, one per line", () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            contact_no: '780-555-0100',
            whatsapp: '+61 400 000 000',
            messenger_link: 'https://m.me/ada',
          }),
        ],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    const lines = within(row)
      .getAllByText(/^(Contact No|WhatsApp|Messenger): /)
      .map((line) => line.textContent)
    expect(lines).toEqual([
      'Contact No: 780-555-0100',
      'WhatsApp: +61 400 000 000',
      'Messenger: https://m.me/ada',
    ])
  })

  it('shows only the lines the contact has', () => {
    useCleaningJobs.mockReturnValue({
      data: { rows: [job({ contact_no: '780-555-0100', whatsapp: '  ' })], total: 1 },
      isFetching: false,
      error: null,
    })
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).getByText('Contact No: 780-555-0100')).toBeInTheDocument()
    expect(within(row).queryByText(/WhatsApp:/)).not.toBeInTheDocument()
    expect(within(row).queryByText(/Messenger:/)).not.toBeInTheDocument()
  })

  it('shows an empty Contact cell for a job with no contact, without "null"', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(row).queryByText(/Contact No:|WhatsApp:|Messenger:/)).not.toBeInTheDocument()
    expect(within(row).queryByText(/null|undefined/)).not.toBeInTheDocument()
  })

  it('shows the address as a link that opens Google Maps in a new tab', () => {
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/pages/CleaningJobList.test.tsx && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

Expect: every test in the file passes, including the 3 new ones and the header-order test. If any other test fails (for example one that counts cells or reads a cell by position), **stop and report** its name.

### Step 4: Full gate

Gate:

```bash
pnpm lint && pnpm typecheck && pnpm test && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:all
```

Expect: lint, typecheck, both vitest runs and the whole of `test:all` (pgTAP, Deno and Playwright included) pass. The e2e test that reads the Status cell with `td:nth-child(3)` still passes because Contact comes after Client.

Then look at the screen in the running app (`pnpm dev`, sign in as an Admin): open Cleaning Jobs. Expect the checks in the acceptance criteria above. Seeded jobs have no contact, so to see lines, edit a job, pick a contact that has a number, save, and look at its row.

## Rollback

Nothing changes in the database. Before the merge: `git checkout main` and delete the branch. After the merge: `git revert` the merge commit, or the commits below in reverse order. A saved column order that already contains `contact` is read with unknown keys dropped (`parseColumnOrder`), so a revert does not break anyone's saved order.

## Conventional commits

Branch: `feat/T3C-F57-Cleaning-Jobs-Contact-Methods` (from `main`, after T3C-F36 is merged). Each commit leaves the suites green.

1. `feat(web): add a helper for the contact method lines`
   - Stage: `src/features/cleaning-jobs/utils/contactMethods.ts`, `src/features/cleaning-jobs/utils/contactMethods.test.ts`
   - Footer: `Refs: T3C-F57`
2. `feat(web): show a Contact column on the cleaning jobs list`
   - Stage: `src/features/cleaning-jobs/utils/columnOrder.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` (the header-order edit must be in this commit, or the suite is red)
   - Footer: `Refs: T3C-F57`
3. `docs(plans): record the cleaning jobs contact column plan`
   - Stage: `.claude/plans/T3C-F57-Cleaning-Jobs-Contact-Methods.md`
   - Footer: `Refs: T3C-F57`

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. The three new row tests in `CleaningJobList.test.tsx` may be split into a separate `test(web)` commit after commit 2, as long as the header-order edit stays in commit 2.

PR title: `feat(web): show the job contact methods on the cleaning jobs list`
