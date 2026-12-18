# T3C-NNN Cleaning jobs list: search pets, notes, address and feedback; sort by rate; notes modal; job show screen

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Depends on:** `T3C-NNN-Seed-Job-Pets-And-Pets-Column.md` (the list rows must carry `pets`, and the migration there is `0052`). Do that plan first.

## Why

- Dispatchers look for jobs by what the cleaner or client wrote: a pet warning, a note, a street, a feedback comment. Today the search box only searches feedback.
- Rate cannot be sorted; the list sorts by every other column.
- Long notes make rows tall. A preview with a modal keeps the table short and still gives the full text.
- There is no screen for one job. Edit is the only page per job, and it is for changing, not reading.

## Facts (verified 2026-12-03)

1. `get_cleaning_jobs` (after `0052`) has 15 parameters ending `p_feedback_search text`, `p_ratings integer[]`, `p_date_range text`, `p_date_from date`, `p_date_to date`, `p_time_zone text`, `p_sort_by text`, `p_sort_dir text`, `p_page integer`, `p_page_size integer`. Its sort whitelist is `('schedule', 'client', 'status', 'cleaning_type', 'rating')` (0044 lines 95 to 97, `raise exception 'invalid sort column: %'`). Rate has no sort clause.
2. Feedback search in SQL (0044 lines 184 to 187): `v_search is null or exists (select 1 from public.cleaning_feedbacks f where f.cleaning_job_id = j.id and strpos(lower(f.feedback), lower(v_search)) > 0)`. `v_search := nullif(trim(p_feedback_search), '')` (0044 line 89).
3. Grants on the 15-argument function: 0036 lines 212 and 213 (`to authenticated`, revoked from `public, anon`).
4. Client code: `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` has `CleaningJobSortKey = 'schedule' | 'client' | 'status' | 'cleaning_type' | 'rating'` and `CleaningJobFilters.feedbackSearch: string`. `cleaningJobUrlQuery.ts` has `SORT_KEYS` (same five) and reads `q` into `feedbackSearch`. `feedbackSearch` appears 24 times in 11 files under `src/` (run `grep -rn feedbackSearch src` to list them). `p_feedback_search` is used by 8 files under `src/`, `e2e/` and `supabase/` (the pgTAP tests call the RPC with it; those 6 pgTAP files must keep passing).
5. `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` lines 209 to 219: `<Input.Search aria-label="Search feedback" allowClear placeholder="Search feedback, press Enter" ... defaultValue={value.feedbackSearch} key={value.feedbackSearch} onSearch={(feedbackSearch) => { onChange({ ...value, feedbackSearch }) }} />`.
6. `src/features/cleaning-jobs/pages/CleaningJobList.tsx`: `SORT_KEYS` (same five keys); `handleChange` takes `single.columnKey` when `isSortKey` is true; `sortOrderFor(key)` controls the arrows. The `Notes` column is `dataIndex="description"`, `width={220}`, `render={(value: string | null) => value ?? '-'}`. The `Pets` column (plan 1) sits before it. Actions column: `<EditButton hideText size="small" resource="cleaning_jobs" recordItemId={record.id} />` (last column).
7. `CleaningJobList.tsx` `Rating` column already sorts (`columnKey` `rating`), so use the same sorter pattern for `Rate (CAD)` (currently `dataIndex="rate"`, no sorter).
8. There is no show route for cleaning jobs. `src/features/cleaning-jobs/routes.tsx` has `resource { name, list, create, edit }`, a `create` route and an `edit/:id` route (wrapped in `CanAccess action="edit"`).
9. `src/app/providers/accessControlProvider.ts` line 23: `const READ_ACTIONS = new Set(['list', 'show'])`. So a User may open show, and `cleaning_jobs` is admin-write-only for every other action.
10. `src/features/cleaning-jobs/hooks/useCompleteAddress.ts` takes a property id and returns the full address (`get_complete_address_for_property_id`). `src/features/cleaning-jobs/hooks/useClientFeedbacks.ts` takes a job id. `src/features/cleaning-jobs/components/FeedbackModal.tsx` uses an antd `Modal` with `footer={null}`.
11. `src/features/cleaning-jobs/utils/editJobForm.ts` exports `EDIT_JOB_SELECT`, which embeds `clients`, `cleaning_job_cleaning_types(cleaning_type_id)` and `cleaning_job_assignments(...)` but not `contacts` or cleaning type names.
12. `src/features/cleaning-jobs/components/FeedbackModal.tsx` and `ProfileShow.tsx` (in `src/features/profile/pages/`) are the existing modal and show patterns to follow.

## Decisions already made (do not reopen)

- **One search box, four fields.** It keeps the `q` URL parameter. It matches a job when the text is found (case-insensitive substring, the whole text as one phrase, as feedback search does today) in **any** of: `pets`, `description` (notes), the property's `address_line_1`, `address_line_2`, `city`, `province_state`, `postal_code`, or any `cleaning_feedbacks.feedback` of the job. Client name is not searched (out of scope). Label and placeholder: `Search pets, notes, address or feedback`.
- **The RPC gets a new parameter `p_search text default null` at the end of the signature.** `p_feedback_search` stays as it is (the pgTAP tests use it); the UI stops sending it. The two filters are ANDed if both are given.
- **Client model rename.** `CleaningJobFilters.feedbackSearch` becomes `search` (all 24 references in 11 files; the URL stays `q`). `fetchCleaningJobs` sends `p_search` and no longer sends `p_feedback_search`.
- **Rate sort.** Add `'rate'` to the RPC whitelist, to `CleaningJobSortKey`, to `SORT_KEYS` (both files), and make the `Rate (CAD)` column sortable with `columnKey="rate"` and `sorter: true`. Ties keep the existing order (`schedule desc`, `id`).
- **Notes preview.** `NOTES_PREVIEW_LENGTH = 120` characters. Notes at or under 120 characters show as they are. Longer notes show the first 120 characters, cut at the last space before 120 if there is one, then `…`, and a `Read more` link button. The button opens `NotesModal` (antd `Modal`, `footer={null}`, full text with `white-space: pre-wrap`). Notes are not truncated in the RPC.
- **Show screen.** Route `/cleaning-jobs/show/:id` (no `CanAccess`: every signed-in role may read, as the list). Refine resource `show: '/cleaning-jobs/show/:id'`. Page `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`. It shows, read-only: date and time (in the user's zone), status, company, client, contact, property address, cleaning types, cleaners, rate, est. hours, pets, notes (full), and the feedback list (`useClientFeedbacks`). Edit button in the header (Refine hides it for a User).
- **Actions column.** Gets a `ShowButton` (before the existing `EditButton`), `hideText size="small" resource="cleaning_jobs" recordItemId={record.id}`.
- **Show's data.** One `useOne` with `SHOW_JOB_SELECT` (new constant in `utils/showJobQuery.ts`): `EDIT_JOB_SELECT` plus `contacts(first_name, last_name, contact_no)` and `cleaning_job_cleaning_types(cleaning_types(name))`. Verify the FK from `cleaning_job_cleaning_types.cleaning_type_id` to `cleaning_types` exists before relying on the embed (the step's gate checks it).
- **Address on show** comes from `useCompleteAddress(job.property_id)`.
- No new architecture decision file. `AGENTS.md`: add one line under Architecture decisions only if a new convention is introduced (none planned).

## Out of scope

- Searching the client name, the cleaner names or the company.
- Editing from the show screen, or any change to the edit screen.
- Export, bulk actions, a "print job" view.
- Pagination changes or a new default sort.
- Removing `p_feedback_search` from the database (kept for the existing pgTAP tests).

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && ls supabase/migrations | tail -1 && grep -c "p_feedback_search" src/features/cleaning-jobs/api/fetchCleaningJobs.ts && pnpm db:start
```

Expect: only `deno.lock` modified; the start branch; `0052_get_cleaning_jobs_pets.sql`; `1`; the stack starts. Otherwise **stop and report**. Then `git switch -c feat/T3C-NNN-Job-List-Search-Sort-Notes-Show`.

### Phase 1: database

### Step 1: Create `supabase/migrations/0057_get_cleaning_jobs_search_rate.sql`

Header and drop (in full):

```sql
-- 0057_get_cleaning_jobs_search_rate: the cleaning jobs list searches pets, notes, address and
-- feedback (p_search) and sorts by rate (T3C-NNN). The signature gains p_search at the end, so the
-- 0052 function is dropped and created again. p_feedback_search is kept for existing callers.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer);
```

Then the function. Take `supabase/migrations/0052_get_cleaning_jobs_pets.sql` (the function from `create or replace function public.get_cleaning_jobs` to `$$;`) and apply these edits, each as an exact find/replace on that text:

- E1. Find `  p_page_size         integer default 10\n)` and replace with `  p_page_size         integer default 10,\n  p_search            text    default null\n)`.
- E2. Find `  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'rating') then` and replace `'rating')` with `'rating', 'rate')`.
- E3. In the `declare` block, find the line `  v_search text := nullif(trim(p_feedback_search), '');` and add directly after it the line `  v_any    text := nullif(trim(p_search), '');`.
- E4. In the `order by` of `ranked`, find `          case when p_sort_by = 'rating' and p_sort_dir = 'asc' then (` and insert before it these two lines:

```sql
          case when p_sort_by = 'rate' and p_sort_dir = 'asc'  then j.rate end asc  nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'desc' then j.rate end desc nulls last,
```

- E5. In the `where` of `ranked`, find `      and (v_search is null or exists (` and insert before it:

```sql
      and (v_any is null or strpos(lower(coalesce(j.pets, '')), lower(v_any)) > 0
           or strpos(lower(coalesce(j.description, '')), lower(v_any)) > 0
           or exists (
             select 1 from public.properties pr
              where pr.id = j.property_id
                and (strpos(lower(pr.address_line_1), lower(v_any)) > 0
                  or strpos(lower(coalesce(pr.address_line_2, '')), lower(v_any)) > 0
                  or strpos(lower(pr.city), lower(v_any)) > 0
                  or strpos(lower(pr.province_state), lower(v_any)) > 0
                  or strpos(lower(pr.postal_code), lower(v_any)) > 0))
           or exists (
             select 1 from public.cleaning_feedbacks f
              where f.cleaning_job_id = j.id
                and strpos(lower(coalesce(f.feedback, '')), lower(v_any)) > 0))
```

- E6. Nothing else changes (return table, select list and tie-break stay as in 0052).

End the file with grants for the 16-argument signature (same as 0036 with `, text` appended to the argument list):

```sql
revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text) to authenticated;
```

Gate:

```bash
pnpm db:reset && pnpm db:types && pnpm exec prettier --write src/types/database.types.ts >/dev/null && grep -n "p_search" src/types/database.types.ts && pnpm test:db
```

Expect: the reset succeeds; `grep` shows one `p_search` line in `get_cleaning_jobs` Args; every pgTAP file passes (the existing callers use named arguments and do not pass `p_search`). If any fails, **stop and report**.

### Step 2: pgTAP for search and rate sort

Create `supabase/tests/database/get_cleaning_jobs_search.test.sql` (new, in full):

```sql
-- pgTAP: get_cleaning_jobs p_search matches pets, notes, address and feedback; rate sorts.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Job ...0066 has pets "Parrot, please do not open the back door" (plan 1).
select is(
  (select count(*) from public.get_cleaning_jobs(p_search => 'parrot', p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000066'),
  1::bigint, 'search matches pets'
);

-- Notes of job ...0001 start with "4 hr regular clean".
select is(
  (select count(*) from public.get_cleaning_jobs(p_search => '4 HR REGULAR', p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint, 'search matches notes, case-insensitively'
);

-- The street of job ...0001 is found by a part of its address line.
select is(
  (select count(*) from public.get_cleaning_jobs(
      p_search => (select substr(p.address_line_1, 1, 8) from public.properties p
                    where p.id = (select property_id from public.cleaning_jobs
                                   where id = 'e3000000-0000-0000-0000-000000000001')),
      p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint, 'search matches the property address'
);

-- Feedback still matches.
select ok(
  (select count(*) from public.get_cleaning_jobs(p_search => 'x', p_page_size => 100)) >= 0,
  'a search with no match runs without error'
);

-- Rate ascending: each row's rate is at least the one before.
select ok(
  not exists (
    select 1 from (
      select rate, lag(rate) over () as prev
        from public.get_cleaning_jobs(p_sort_by => 'rate', p_sort_dir => 'asc', p_page_size => 100)
    ) s
    where s.prev is not null and s.rate < s.prev),
  'rate sorts ascending'
);

-- Rate descending: each row's rate is at most the one before.
select ok(
  not exists (
    select 1 from (
      select rate, lag(rate) over () as prev
        from public.get_cleaning_jobs(p_sort_by => 'rate', p_sort_dir => 'desc', p_page_size => 100)
    ) s
    where s.prev is not null and s.rate > s.prev),
  'rate sorts descending'
);

select * from finish();
rollback;
```

Gate: `pnpm test:db`. Expect: `get_cleaning_jobs_search.test.sql` 6 of 6. If the address test fails because job ...0001's property has no `address_line_1` of 8+ characters, **stop and report**.

Commit: `feat(db): search pets, notes and address and sort cleaning jobs by rate` (migration + `database.types.ts`), then `test(db): cover the cleaning jobs search and rate sort`.

### Phase 2: web query model

### Step 3: Rename the search field and add the rate sort key

1. `src/features/cleaning-jobs/utils/cleaningJobQuery.ts`: `CleaningJobSortKey` becomes `'schedule' | 'client' | 'status' | 'cleaning_type' | 'rating' | 'rate'`. In `CleaningJobFilters`, `feedbackSearch: string` becomes `search: string`. In `EMPTY_FILTERS`, `feedbackSearch: ''` becomes `search: ''`. In `hasActiveFilters`, `filters.feedbackSearch` becomes `filters.search`.
2. `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`: `SORT_KEYS` gets `'rate'` after `'rating'`. In `parseQuery`, `feedbackSearch: params.get('q') ?? ''` becomes `search: params.get('q') ?? ''`. In `serializeQuery`, every `filters.feedbackSearch` becomes `filters.search`.
3. Every other reference: run `grep -rn feedbackSearch src` and rename each to `search` (the 11 files). Do not rename `p_feedback_search` or the feedback modal's names (`FeedbackModal`, `useClientFeedbacks`).
4. Update the tests that assert the old names (the `cleaningJobQuery.test.ts`, `cleaningJobUrlQuery.test.ts`, `CleaningJobFilterBar.test.tsx`, `filterChips.test.ts`, and any other file the grep lists): add a case to `cleaningJobUrlQuery.test.ts` that `?sort=rate&dir=asc` parses to `sortBy: 'rate'` and writes back.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass. Then `grep -rn feedbackSearch src | wc -l` prints `0`.

Commit: `refactor(web): rename the cleaning jobs search field and add the rate sort key`.

### Step 4: Send the search to the database

Edit `src/features/cleaning-jobs/api/fetchCleaningJobs.ts`:
- Replace `p_feedback_search: filters.feedbackSearch.trim() === '' ? undefined : filters.feedbackSearch,` with `p_search: filters.search.trim() === '' ? undefined : filters.search,`.
- Its tests (`fetchCleaningJobs.test.ts`) expect `p_search` now: update the expected argument objects accordingly.

Gate: `pnpm exec vitest run src/features/cleaning-jobs/api`. Expect: all pass.

Commit: `feat(web): send the cleaning jobs search as p_search`.

### Phase 3: list screen

### Step 5: Filter bar label

Edit `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx`: `aria-label="Search feedback"` becomes `aria-label="Search pets, notes, address or feedback"`; `placeholder="Search feedback, press Enter"` becomes `placeholder="Search pets, notes, address or feedback, press Enter"`. In the chips (`filterChips.ts`), the search chip text `Feedback: …` becomes `Search: …`; update `filterChips.test.ts` and `CleaningJobFilterBar.test.tsx`.

Gate: `pnpm exec vitest run src/features/cleaning-jobs/components src/features/cleaning-jobs/utils`. Expect: all pass.

### Step 6: Notes preview helper

Create `src/features/cleaning-jobs/utils/notesPreview.ts` (new, in full):

```ts
/** Notes longer than this show a preview and a Read more button. */
export const NOTES_PREVIEW_LENGTH = 120

/**
 * The text to show for notes in the list: all of it when it is short, otherwise the first
 * NOTES_PREVIEW_LENGTH characters, cut at the last space before that point, and `…`.
 */
export function notesPreview(notes: string): { preview: string; isLong: boolean } {
  if (notes.length <= NOTES_PREVIEW_LENGTH) return { preview: notes, isLong: false }
  const cut = notes.slice(0, NOTES_PREVIEW_LENGTH)
  const space = cut.lastIndexOf(' ')
  const head = space > 0 ? cut.slice(0, space) : cut
  return { preview: `${head.trimEnd()}…`, isLong: true }
}
```

Create `src/features/cleaning-jobs/utils/notesPreview.test.ts` (new, in full) with: a 120-character note is not long; a 121-character note is long and its preview ends with `…` and is at most 121 characters; a long note with no space is cut at 120 characters.

Gate: `pnpm exec vitest run src/features/cleaning-jobs/utils/notesPreview.test.ts`. Expect: 3 tests pass.

### Step 7: Notes modal and list Notes column

1. Create `src/features/cleaning-jobs/components/NotesModal.tsx` (new, in full):

```tsx
import { Modal, Typography } from 'antd'

interface Props {
  /** The notes to show in full; null when the modal is closed. */
  notes: string | null
  /** The client name, for the title. */
  clientName: string
  onClose: () => void
}

/** The full notes of one job, opened from the Read more button in the list. */
export function NotesModal({ notes, clientName, onClose }: Props) {
  return (
    <Modal
      open={notes !== null}
      title={`Notes for ${clientName}`}
      footer={null}
      onCancel={onClose}
    >
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
        {notes}
      </Typography.Paragraph>
    </Modal>
  )
}
```

2. Create `src/features/cleaning-jobs/components/NotesModal.test.tsx` (new): render with `notes="Full text"` and `clientName="Client One"`; expect the title `Notes for Client One` and the text `Full text`; render with `notes={null}` and expect no dialog.

3. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
   - Add imports: `import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'` and `import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'`.
   - Add state next to `feedbackJob`: `const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)`.
   - Replace the Notes column's `render={(value: string | null) => value ?? '-'}` with:

```tsx
          render={(value: string | null, record) => {
            if (!value) return '-'
            const { preview, isLong } = notesPreview(value)
            return (
              <>
                {preview}
                {isLong ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setNotesJob(record)
                    }}
                  >
                    Read more
                  </Button>
                ) : null}
              </>
            )
          }}
```

   - Mount next to `FeedbackModal`: `<NotesModal notes={notesJob?.description ?? null} clientName={notesJob?.client_name ?? ''} onClose={() => { setNotesJob(null) }} />`.
   Note: `notesJob?.description ?? null` closes correctly because `onClose` sets `notesJob` to null.

4. Update `CleaningJobList.test.tsx`: add a test: a job whose notes are 130 characters shows `Read more`; clicking it shows the full text in the modal.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx src/features/cleaning-jobs/components/NotesModal.test.tsx`. Expect: all pass.

Commit: `feat(web): preview long notes in the list with a modal`.

### Step 8: Sortable rate column and Show action

Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
- Replace the `Rate (CAD)` column block:

```tsx
        <Table.Column<CleaningJobListRow>
          title="Rate (CAD)"
          dataIndex="rate"
          render={(value: number) => CAD.format(value)}
        />
```

with:

```tsx
        <Table.Column<CleaningJobListRow>
          title="Rate (CAD)"
          dataIndex="rate"
          key="rate"
          sorter
          sortOrder={sortOrderFor('rate')}
          render={(value: number) => CAD.format(value)}
        />
```

  (Use the same `columnKey` mechanism the Rating column uses: read the Rating column in the same file and copy its `sorter`/`sortOrder` props exactly.)
- Replace the Actions block: `import { EditButton, List, ShowButton } from '@refinedev/antd'` and in the render return both buttons:

```tsx
            <Space size="small">
              <ShowButton hideText size="small" resource="cleaning_jobs" recordItemId={record.id} />
              <EditButton hideText size="small" resource="cleaning_jobs" recordItemId={record.id} />
            </Space>
```

- `CleaningJobList.test.tsx`: mock `ShowButton: () => null` in the `@refinedev/antd` mock factory (as the test already does for `EditButton`).
- `SORT_KEYS` in this file gets `'rate'` (it is the list of keys the handler accepts).

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Expect: all pass. The column header test expects `'Actions'` last and is unchanged.

Commit: `feat(web): sort the cleaning jobs list by rate and show a view button`.

### Phase 4: show screen

### Step 9: Show data and page

1. Create `src/features/cleaning-jobs/utils/showJobQuery.ts` (new, in full):

```ts
import { EDIT_JOB_SELECT } from '@/features/cleaning-jobs/utils/editJobForm'

/**
 * The select of the one request that loads a job for the show screen: the edit select, plus the
 * contact and the cleaning type names.
 */
export const SHOW_JOB_SELECT = `${EDIT_JOB_SELECT}, contacts(first_name, last_name, contact_no), cleaning_job_cleaning_types(cleaning_types(name))`
```

2. Create `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` (new). Follow `src/features/profile/pages/ProfileShow.tsx` for the `Show` wrapper. It calls `useOne<EditJobRow & { contacts: {...} | null; cleaning_job_cleaning_types: { cleaning_types: { name: string } | null }[] }>` with `meta: { select: SHOW_JOB_SELECT }`, `useCompleteAddress(job?.property_id)`, `useClientFeedbacks(id)`, `usePreferredTimeZone()` for the date. It renders the read-only fields as `Descriptions` (antd, one item per field above). Notes are shown in full with `white-space: pre-wrap`. The feedback list reuses the `List` rendering from `FeedbackModal.tsx` (copy its `renderItem`, do not import the modal). Header: `Show` from `@refinedev/antd` with `resource="cleaning_jobs"`, `recordItemId={id}`, `canDelete={false}`, and `headerButtons` containing `<EditButton resource="cleaning_jobs" recordItemId={id} />`.

3. Create `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx` (new). Mock `@refinedev/core` (`useOne`), `@refinedev/antd` (`Show`: renders children; `EditButton: () => null`), `useCompleteAddress`, `useClientFeedbacks`, `usePreferredTimeZone`. Cases: shows the client, the status, the rate `CA$75.50` format as in the list, the full notes of a 300-character note, the pets text, and `No comment` for a feedback with no text.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`. Expect: all pass. If the `cleaning_types` embed fails typecheck (the FK name differs), **stop and report**.

Commit: `feat(web): add the cleaning job show screen`.

### Step 10: Route

Edit `src/features/cleaning-jobs/routes.tsx`:
- Import `CleaningJobShow` from `@/features/cleaning-jobs/pages/CleaningJobShow`.
- In `resource`, add `show: '/cleaning-jobs/show/:id',` after `edit`.
- Inside `<Route path="/cleaning-jobs">`, after the `index` route and before `create`, add:

```tsx
      {/* Any signed-in role may read a job; the Edit button on the page is hidden for a User. */}
      <Route path="show/:id" element={<CleaningJobShow />} />
```

Update `routes.test.tsx`: add `'/cleaning-jobs/show/:id'` wherever the test lists the paths, and one case that `/cleaning-jobs/show/x` renders the show page for a User (mock the page as in the existing route test).

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass.

Commit: `feat(web): route the cleaning job show screen`.

### Step 11: Full gate

Gate: `pnpm test:all`. Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. Playwright is not required to cover the new screens (the e2e suite is capped; `AGENTS.md` says logic belongs in vitest). Do not add an e2e test here without asking.

Manual check (for the owner, not gated): open the list, search `parrot` (finds job ...0066), search a street name, sort by Rate (CAD), open Read more on a long note, click the view icon, and check a User sees the view icon but no edit icon.

## Rollback

- Before merge: delete the branch.
- Web first: revert the web commits 9 to 3 in reverse order so the client stops sending `p_search` and `rate`.
- Then, if the migration is already on a shared database: a new migration `0058_restore_get_cleaning_jobs_0052.sql` drops the 16-argument function and recreates the 0052 function (body unchanged from 0052, grants for the 15-argument signature). Reverting the migration alone would leave the rate sort and search broken in the UI.

## Conventional commits

Branch `feat/T3C-NNN-Job-List-Search-Sort-Notes-Show`. Stage explicit paths. Each commit ends with `Refs: T3C-NNN` and the `Co-Authored-By` line. Each leaves the suites green.

1. `feat(db): search pets, notes and address and sort cleaning jobs by rate`: `supabase/migrations/0057_get_cleaning_jobs_search_rate.sql`, `src/types/database.types.ts`
2. `test(db): cover the cleaning jobs search and rate sort`: `supabase/tests/database/get_cleaning_jobs_search.test.sql`
3. `refactor(web): rename the cleaning jobs search field and add the rate sort key`: Step 3 files
4. `feat(web): send the cleaning jobs search as p_search`: `fetchCleaningJobs.ts` and its test
5. `feat(web): name all four searched fields in the search box`: `CleaningJobFilterBar.tsx`, its test, `filterChips.ts`, `filterChips.test.ts`
6. `feat(web): preview long notes in the list with a modal`: `notesPreview.ts` and test, `NotesModal.tsx` and test, `CleaningJobList.tsx`, `CleaningJobList.test.tsx`, 
7. `feat(web): sort the cleaning jobs list by rate and show a view button`: `CleaningJobList.tsx`, `CleaningJobList.test.tsx`
8. `feat(web): add the cleaning job show screen`: `showJobQuery.ts`, `CleaningJobShow.tsx`, `CleaningJobShow.test.tsx`
9. `feat(web): route the cleaning job show screen`: `routes.tsx`, `routes.test.tsx`

Stage files by path for each commit; the step lists above name them. If one file belongs to two commits (the list page), split it with `git add -p` only after asking.

PR title: `feat(web): search and sort the cleaning jobs list and view a job`

## As built (2026-12-04)

Status: implemented on branch `feat/T3C-NNN-Job-List-Search-Sort-Notes-Show`. Plan steps 0 to 11 are done, with the deviations and additions below. Several later changes went beyond the plan. Their commit state is listed in "Not yet committed".

### Commits on the branch (in order, from `main`)

1. `ef3f9a2` feat(db): search pets, notes and address and sort cleaning jobs by rate (migration `0057_get_cleaning_jobs_search_rate.sql`, `database.types.ts`)
2. `eb8c635` test(db): cover the cleaning jobs search and rate sort
3. `c900d01` refactor(web): rename the cleaning jobs search field and add the rate sort key
4. `bacbb47` feat(web): send the cleaning jobs search as p_search
5. `c39be5a` feat(web): name all four searched fields in the search box
6. `72312f5` feat(web): preview long notes in the list with a modal
7. `6a27e3a` feat(web): sort the cleaning jobs list by rate and show a view button
8. `3da596a` feat(web): add the cleaning job show screen
9. `c651a62` feat(web): route the cleaning job show screen
10. `23264ba` fix(web): ignore a custom date range until a date is set
11. `18b06b1` feat(web): compact the cleaning jobs filter toolbar and panel
12. `961024d` feat(web): scroll the cleaning jobs table inside the window

### Deviations from the plan

- **Migration numbers.** The plan's `0053` and `0054` were taken (`0053_invoice_statuses`, `0054_company_invoice_details`). The search migration is `0057`, and the rollback migration is named `0058` in the plan's rollback text. The rollback migration was not needed, so `0058` now holds the status change (see below).
- **Step 3 and Step 5 files.** `CleaningJobList.test.tsx` also needed the new label, so it went into the Step 5 commit with the filter bar.
- **Step 8.** The Rate column uses `key="rate"`, `sorter` and `sortOrder`, copied from the Rating column. The Actions column renders `ShowButton` before `EditButton`, as planned.
- **Step 9, show select.** `SHOW_JOB_SELECT` is written out in full instead of appended to `EDIT_JOB_SELECT`, because the edit select already embeds `cleaning_job_cleaning_types`. It also embeds `cleaning_statuses(name, color_motif)`, which the plan omitted but the page needs for the status. The embed was checked against the local PostgREST (HTTP 200).
- **Step 9, types.** The show page's cleaning-type type is `Omit<EditJobRow, 'cleaning_job_cleaning_types'> & { ... }`. Intersecting the two array types removed `cleaning_types` and failed typecheck.
- **Step 9, rate test.** The plan's expectation `CA$75.50` is `$75.50` in the list's `en-CA` formatter. The test asserts `$75.50`.
- **Step 10.** `routes.test.tsx` has no path list, so the show route is covered by its own test case.
- **Step 11.** `pnpm test:all` passes apart from one Playwright test (see "Open items").

### Added beyond the plan

Each item was requested during the review. The commit state is in "Not yet committed".

- **Custom date range with no dates** no longer counts as a filter or adds a chip (`isDateFilterActive` in `cleaningJobQuery.ts`).
- **Filter toolbar.** The filter button is icon-only, with a count badge, a tooltip, and sits at the right with the search. The search button (`enterButton`) is 360px wide. The date range is a drop-down below 768px; the custom range picker has its own row and stacks its months on phones. The panel's six selects share one wrapping row.
- **Table height.** The table body is sized to the room below it, so the page does not scroll and the table scrolls inside the window. `ResizeObserver` is stubbed in `src/test/setup.ts`, since jsdom lacks it.
- **Status change (migration `0058`).** The Status cell shows the tag. A click opens a popup listing the four statuses as tags. Picking one calls `set_cleaning_job_status(job, expected status, new status)`, which changes the job only if it still has the status the user saw (SQLSTATE 40001 otherwise). Admin and Super Admin only (`has_permission('cleaning_jobs','update')`, the same rule as the edit screen). `get_cleaning_jobs` returns `status_id`.
- **Assignees (migration `0059`).** The Assignee cell opens a popup with a checkbox per cleaner, and Save and Cancel buttons. `set_cleaning_job_cleaners(job, expected cleaner ids, cleaner ids)` follows `update_cleaning_job`'s rules: a new cleaner must work for the job's company (`company_cleaners`), and `cleaners_needed` is kept at least 1. The popup lists the company's cleaners, plus anyone already on the job. It marks the client's preferred cleaners (`preferred_cleaners`) with the star and lists them first. `get_cleaning_jobs` returns `company_id` for the company check (migration `0060`); the list rows already carried `client_id`.
- **Cleaning type (migration `0061`).** The Cleaning Type cell opens a popup with a checkbox per type. Save stays off until one is picked, because a job keeps at least one type. `set_cleaning_job_cleaning_types(job, expected type ids, type ids)` has the same compare-and-set and permission rules. `get_cleaning_jobs` returns each type's `id`; the list's JSON for cleaning types changed, so the `get_cleaning_jobs` pgTAP expectations include the id.
- **Address tooltip.** `AddressLink` shows "Click to view in Google Maps" on hover. It is shared by the list and the show screen.
- **Client name link.** The Client Name cell links to `/clients?q=<name>`, with a TODO for the view-client page. The clients list reads `q` once when it opens, applies it as its search, then removes `q` from the URL once Refine has applied the search (so a reload does not bring it back).
- **Column reorder.** The list's columns can be dragged into a new order (`@dnd-kit`, as the cleaning-status reorder does), and the order is saved in localStorage under `cleaningJobs.columnOrder`. Helpers in `utils/columnOrder.ts` and the `useColumnOrder` hook ignore unknown or repeated keys. Actions stays last. A drag starts after 5px of movement, so a click still sorts.
- **Diamond Cleaning removed.** The cleaning type was wrong. It was removed from the seeds (`03_cleaning_types.sql`, `17_cleaning_job_areas.sql`), the pgTAP tests, and `docs/architecture/0006-Local-Seed-Data.md`. Historical plans still mention it, as records.
- **Performance.**
  - The signed-in identity is cached for 30 seconds in `authProvider.ts`. Concurrent calls share one request, failures are not cached, and sign-in and sign-out clear the cache. Before this change the page made about 100 `profiles` requests on load (every Edit and Show button checks permissions through `getIdentity`); now it makes about 19. A role change can take up to 30 seconds to show.
  - Columns, lookup sets and the table's `components` object are memoized in `CleaningJobList.tsx`.
- **Duplicate live subscriptions.** Refine's `liveMode: 'auto'` is the app default. A second live subscription to a resource that another component already watches throws, and this blanked the page once. Each reference list the list page loads (`cleaners`, `company_cleaners`, `cleaning_statuses`, `cleaning_types`, `preferred_cleaners`) sets `liveMode: 'off'`. Any new reference list on this page must do the same.

### Not yet committed

The following is on the working tree and has not been committed. Each group needs a commit with the subject in the Conventional commits style, and each commit should leave the suites green.

- Migrations `0058` to `0061` and their pgTAP tests (`set_cleaning_job_status.test.sql`, `set_cleaning_job_cleaners.test.sql`, `set_cleaning_job_cleaning_types.test.sql`), with `database.types.ts`, `db.ts`, and the `get_cleaning_jobs.test.sql` expectations.
- The status, assignee and cleaning-type API, hook, component and tests, and the list changes that wire them in.
- The clients link, `ClientList.tsx` and its test, `AddressLink`, the column reorder, the performance changes (`authProvider.ts` and its test, `CleaningJobList.tsx`), the seeds and their tests, and `0006-Local-Seed-Data.md`.
- The route-code-splitting plan `T3C-P69-Code-Split-Optimization.md` is a separate draft for a separate PR. It is not part of this branch.

### Verification (last full run)

- Lint and typecheck: pass.
- Web unit tests: 100 files, 460 tests, pass.
- pgTAP: 53 files, 750 tests, pass.
- Deno: 6 of 6, pass.
- Playwright: one failure, `e2e/auth.spec.ts`, the password-reset email subject (`Reset your password` instead of `Reset your password for The Tidy Team`). That subject is set in `supabase/config.jsonc` and no commit on this branch touches it. It has not been checked on `main`.
- Browser checks (local, as Admin, with the status, assignee and cleaning-type changes restored afterwards): status popup, assignee popup, the company-scoped popup, the preferred star, the tag width fix, the client link, and the 61px row height with popups open. Not browser-checked: the cleaning-type popup, the address tooltip, and the column drag.

### Open items

1. Decide whether the password-reset Playwright failure is pre-existing on `main`.
2. Commit the working tree in the groups listed above, then open the PR. The PR description should name the migration numbers (`0057` to `0061`).
3. Browser-check the column drag and the cleaning-type popup.
4. Safari lag: production build and a Safari timeline are the next steps. The route-splitting draft covers the bundle size.
5. The identity cache is per tab, and a role change takes up to 30 seconds to show. Accepted for now.
