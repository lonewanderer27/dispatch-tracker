# T3C-F72 Feedback modal: view, edit and add client feedback on a cleaning job

> **Record of work already done.** This plan was written after the change was implemented, so the
> steps below describe each commit and point to it for the final code instead of repeating every
> file. To redo it from scratch, follow the steps in order, run every gate and compare with
> "Expect". Stop and report on any mismatch. Do not `git add -A`, commit or push unless asked.

## User story

As operations, I should be able to record the client's feedback on a cleaning job, read each
feedback in a modal, and edit it later.

## Acceptance criteria (QA)

Cleaning jobs list

1. The Feedback column shows, for a job with feedback, the newest comment as a link (one line,
   ellipsis, full text in a tooltip). A job with more than one feedback also shows a `+n` tag.
2. For a job with no feedback, a user who may create feedback sees a dashed "+ Add feedback" button;
   any other user sees `-`.
3. Clicking the comment, the `+n` link, the "+ Add feedback" button or the Rating stars opens the
   feedback modal for that job.

Feedback modal, view mode 4. The header has Back and Next buttons with the rating stars as the centre title, shown like in
the list. Back goes to the newer feedback and Next to the older one (tooltips "Newer" and
"Older"). Back is disabled on the newest and Next on the oldest. 5. Back and Next are hidden when the job has only one feedback. On a narrow screen they show only
their icons. Left and Right arrow keys do the same as Back and Next. 6. The body shows the client name, the client's comment (or "No comment") and the date in the
preferred time zone. The footer shows "n of m" on the left. 7. The footer shows **Update** (primary) only when the job has a feedback and the user may update
feedback. **New feedback** shows only when the user may create feedback. 8. While loading the body shows a skeleton. A load error shows an alert and hides Update.

Edit and new mode 9. Update switches the same modal to edit mode: the title becomes "Edit feedback", the stars and
the comment become editable, and the footer shows Cancel and Save. Back and Next are hidden. 10. New feedback opens the form with no rating and an empty comment. A job with no feedback opens
straight into it for a user who may create; a user who may not sees "No feedback yet". 11. Save is disabled until a rating of 1 to 5 is chosen (stars cannot be cleared; "Pick a rating
to save" shows until then). Ctrl or Cmd plus Enter saves. A blank comment saves as no comment. 12. After Save the modal returns to view mode on the saved feedback (a new feedback shows first)
and the list and the Show page show the change. A database refusal shows as an alert in the
form. 13. Closing a changed form (X, Esc, Cancel) asks "Discard changes?"; clicking the backdrop does not
close it while editing. An untouched form closes without asking.

Job page (Show) 14. The Feedback section shows the average (half-star rounding, one decimal) and "N feedback(s)",
and an "Add feedback" button for a user who may create. 15. It lists the 3 newest feedbacks (stars, date, comment clamped to 3 lines); with more than 3 a
"Show all N" / "Show fewer" button appears. 16. Clicking a feedback opens the modal at that feedback; "Add feedback" opens it on the New
feedback form. 17. With no feedback it shows "No feedback yet" (plus a primary "Add feedback" for a user who may
create). A load error shows an alert.

Permissions 18. Admin and Super Admin can create and update feedback; User can only read it (Back, Next and
all views still work). The database enforces this through row level security.

## Why

The Feedback column only showed a read-only list, and the Show page a plain list. Operations
could not record or correct client feedback in the app. A job can have several feedbacks, so the
views must step through them and stay readable.

## Facts (verified 2026-12-09)

1. `supabase/migrations/0025_cleaning_feedbacks.sql` defines `cleaning_feedbacks` (`id`,
   `cleaning_job_id`, `rating` 0 to 5, `feedback` nullable text, `created_at`), RLS, and
   permissions: Admin and Super Admin read and write, User reads only. No migration is needed.
2. `get_client_feedbacks_for_cleaning_job_id` returns a job's feedbacks newest first; the type is
   `ClientFeedback` in `src/types/db.ts:45` (`feedback` can be null).
3. `src/features/cleaning-jobs/hooks/useClientFeedbacks.ts` reads them; key is
   `cleaningJobKeys.feedbacks(id)` under `cleaningJobKeys.all` (`['cleaning-jobs', ...]`).
4. Before this change `FeedbackModal.tsx` took `job: CleaningJobListRow | null`, was a read-only
   `List`, and the list cell showed `-`, the comment (one feedback) or "View all (n)".
5. `CleaningJobShow.tsx` rendered the Feedback section inline with a plain `List`.
6. Permission checks use Refine `useCan({ resource, action })`; the list already used
   `cleaning_jobs` `edit` for its dropdowns.
7. antd static `Modal.confirm` is unreliable under React 19, so the modal uses `Modal.useModal()`.
8. Tests must not need `.env.local`: a test that reaches `@/shared/supabase` must mock the page,
   hook or `@/shared/supabase` (AGENTS.md).
9. No seeded job has more than one feedback (12 rows, one per job on 2026-12-09).

## Decisions already made (do not reopen)

- No migration and no new RPC. Writes go through `supabase.from('cleaning_feedbacks')` with
  `.insert(...)` or `.update(...).eq('id', id)`, each followed by `.select('id').single()` so a
  row hidden by RLS throws instead of silently doing nothing.
- One modal for every read and write, reused by the list and the Show page. No inline editor.
- Back is newer, Next is older (data is newest first).
- Hide Update and New feedback with `useCan` on `cleaning_feedbacks` (`edit` and `create`).
- Rating must be 1 to 5 in the UI (the table allows 0).
- The "Show all" state is local, not in the URL (a detail view; ADR 0014 covers lists only).
- No new ADR: no data model, auth or layout change.
- Open question (does not block): who recorded a feedback and whether it was edited need `updated_at`
  and a user column in the RPC.

## Out of scope

- Deleting a feedback (needs a permission decision and an API).
- Who recorded or edited a feedback, "edited" label.
- A timeline view and a star-distribution chart.
- A shared `FeedbackSummary` component (no other page shows ratings yet).
- New e2e tests (the lean suite stays at its target size).

## Steps

### Step 0 Branch and baseline

```bash
git switch -c feat/T3C-F72-Feedback-Modal
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

Expect: exit 0.

### Step 1 Data access (commit 1) and its tests (commit 2)

Add, each taking the client as an argument, with its own test:

- `src/features/cleaning-jobs/api/createClientFeedback.ts`: `{ cleaningJobId, rating, feedback }`
  inserts one row.
- `src/features/cleaning-jobs/api/updateClientFeedback.ts`: `{ id, rating, feedback }` updates one
  row.
- `src/features/cleaning-jobs/hooks/useCreateClientFeedback.ts` and `useUpdateClientFeedback.ts`:
  `useMutation` that calls the function with `supabase` and, on success, awaits
  `invalidateQueries({ queryKey: cleaningJobKeys.all })`.

Both functions throw `new Error(error.message)` on a database error. Final code: commits
`f8593d6` and `0a8e8b7`.

Gate:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/api src/features/cleaning-jobs/hooks
```

Expect: exit 0.

### Step 2 Rebuild `FeedbackModal.tsx` with its test (commit 3)

Edit `src/features/cleaning-jobs/components/FeedbackModal.tsx`:

- Props: `job: Pick<CleaningJobListRow, 'id' | 'client_name'> | null`, `timeZone`, `onClose`,
  optional `initialIndex` (default 0) and `initialMode` (`'view' | 'new'`, default `'view'`).
- State: `index`, `chosenMode` (`view`, `edit`, `new`), `rating`, `text`. Derived: `mode` becomes
  `new` when `chosenMode` is `view`, the job has no feedback, nothing is loading or failed, and the
  user may create; `dirty` compares the form with its starting values.
- View title: `Back`, `Rate disabled`, `Next` in a `role="group"` with an aria-label
  "Feedback i of n, r out of 5 stars"; Back and Next only when there is more than one feedback;
  `Tooltip` "Newer" and "Older"; icon only when `Grid.useBreakpoint().sm === false`.
- Edit and new title: "Edit feedback" or "New feedback". Body: `Rate allowClear={false}` (unrated
  star colour from `ConfigProvider` token `colorTextQuaternary`, 28px) and an autofocused
  `Input.TextArea`; Ctrl or Cmd plus Enter saves; "Pick a rating to save" while rating is 0.
- Footer: "i of n" left; view mode **New feedback** (if `useCan` create) and **Update** (if a
  feedback exists, `useCan` edit and no load error); edit mode **Cancel** and **Save**
  (disabled while rating < 1, loading while saving).
- `maskClosable={!editing}`; closing or Cancel with a dirty form calls
  `confirmModal.confirm({ title: 'Discard changes?', ... })` from `Modal.useModal()`.
- A `keydown` listener (window) moves the index on Left and Right while viewing and not typing.
- Create success: `setIndex(0)` and back to view; update success: back to view. Load error: alert in
  the body; save error: alert in the form. Loading: `Skeleton`. Empty and may not create: `Empty`.
- Mount with `key={job?.id}` (list) or a per-open key (Show) so state resets.

Rewrite `FeedbackModal.test.tsx` to cover: stepping with Back and Next and "n of m"; Update and
save; New feedback needs a rating; hidden buttons for a read-only user; empty states; single
feedback hides Back and Next; discard confirm and Keep editing; untouched cancel; database error;
dismiss. Mock `@refinedev/core` `useCan` and the three hooks. Final code: commit `f4e54db`.

Gate:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/components/FeedbackModal.test.tsx
```

Expect: exit 0.

### Step 3 List cells (commit 4)

Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:

- `useCan({ resource: 'cleaning_feedbacks', action: 'create' })` as `canCreateFeedback`; add
  `canCreateFeedback?.can` to the `columns` memo dependencies.
- Feedback column, `width={200}`: no feedback and may create gives a dashed small
  `Button` with `PlusOutlined` and text "Add feedback"; no feedback and may not gives `-`;
  otherwise the newest comment (sort by `created_at` descending) as `Typography.Link` with
  `ellipsis` and `title={comment}` (a `Link` only takes a boolean `ellipsis`) and, for more than one feedback, `<Tag>+n</Tag>`. Each opens
  `setFeedbackJob(record)`.
- Rating column: wrap the stars (and "avg of n") in a `Button type="text"` with
  `aria-label="Open feedback"` that opens the modal.
- `<FeedbackModal key={feedbackJob?.id} ... />`.

Update `CleaningJobList.test.tsx`: mock `useCreateClientFeedback` and `useUpdateClientFeedback`; the
several-feedback test clicks the newest comment, checks the `+1` tag and the dialog, and steps with
Next. Final code: commit `977ca25`.

Gate:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

Expect: exit 0.

### Step 4 Show page section (commit 5) and its test (commit 6)

Add `src/features/cleaning-jobs/components/JobFeedbackSection.tsx` (`jobId`, `clientName`,
`timeZone`): `useClientFeedbacks`, `useCan` create, local `showAll` (3 newest, "Show all N" and
"Show fewer"), local `modal` state `{ index, mode, key }`. Title "Feedback" with `marginTop: 24`.
Header row (`Flex`, wraps): `Rate allowHalf` of the average rounded to the nearest half, the
average with one decimal, "· N feedback(s)", and an "Add feedback" button (if may create). Each
item is a full-width `Button type="text"` with the aria-label "Feedback i of n, r out of 5 stars",
small stars, date, and the comment in `Typography.Paragraph ellipsis={{ rows: 3 }}` (or "No
comment"). States: `Skeleton`, error `Alert`, `Empty` with a primary Add button when allowed.
Renders `<FeedbackModal key={modal.key} initialIndex initialMode ... />` only while open.

Edit `CleaningJobShow.tsx`: replace the inline section with
`<JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />`
and drop the unused imports. Edit `CleaningJobShow.test.tsx`: add `useCan` to the
`@refinedev/core` mock and mock `FeedbackModal` to `() => null`.

Add `JobFeedbackSection.test.tsx`: average and count; 3 shown and Show all and Show fewer; no
Show all for 3 or fewer; opens at the clicked index; Add opens New; Add hidden without permission;
"No comment"; both empty states; error. Final code: commits `a4ae568` and `7fe617e`.

Gate:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

Expect: exit 0, every file passes without `.env.local`.

### Step 5 Final gates

```bash
pnpm typecheck
pnpm exec eslint src/features/cleaning-jobs
pnpm exec prettier --check src/features/cleaning-jobs/components/FeedbackModal.tsx src/features/cleaning-jobs/components/JobFeedbackSection.tsx src/features/cleaning-jobs/pages/CleaningJobList.tsx src/features/cleaning-jobs/pages/CleaningJobShow.tsx
```

Expect: `pnpm typecheck` (`tsc -b`, the project's own gate; `tsc --noEmit -p .` skips the project references) exit 0; eslint 0 errors (one existing warning in `CleaningJobFilterBar.tsx:106`);
prettier clean.

By eye (`pnpm db:start`, `pnpm dev`, sign in as `admin@example.com`; local only): walk through
acceptance criteria 1 to 17, then sign in as `user@example.com` for criterion 18. Add a second
feedback to a job first to see Back and Next. Screenshots are in
`.claude/pr/T3C-F72-Feedback-Modal/screenshots/`.

## Rollback

No migration and no data change. Revert the six commits (or delete the branch before merging):

```bash
git revert --no-edit 7fe617e a4ae568 977ca25 f4e54db 0a8e8b7 f8593d6
```

## Conventional commits

Branch: `feat/T3C-F72-Feedback-Modal`. Each commit ends with `Refs: T3C-F72` and the
`Co-Authored-By` line. PR title: `feat(web): add a feedback modal to record and edit job feedback`.

1. `feat(web): add create and update data access for client feedback`: the two api files and two hooks.
2. `test(web): cover creating and updating client feedback`: their four tests.
3. `feat(web): step through, edit and add feedback in the modal`: `FeedbackModal.tsx` and its test.
4. `feat(web): open the feedback modal from the list cells`: `CleaningJobList.tsx` and its test.
5. `feat(web): add a feedback summary and add button to the job page`: `JobFeedbackSection.tsx`,
   `CleaningJobShow.tsx` and its test.
6. `test(web): cover the job page feedback section`: `JobFeedbackSection.test.tsx`.
7. `docs(plans): add the T3C-F72 feedback modal plan`: this file.
8. `fix(web): use a boolean ellipsis on the feedback link`: `CleaningJobList.tsx`, found by `pnpm typecheck`.
9. `docs(plans): fix the T3C-F72 ellipsis and typecheck notes`: this file.
