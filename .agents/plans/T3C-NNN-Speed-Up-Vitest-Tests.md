# T3C-NNN Speed up Vitest unit and component tests

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- The Vitest suite (`pnpm test -- --maxWorkers=2`) currently takes **196.53s** across 230 test files (1,085 tests) in GitHub CI:
  - **26% (`143.84s`)** is spent creating `jsdom` 230 times — once per file, including **102 pure `.test.ts` files** that never touch the DOM.
  - **30%** is spent re-importing and re-evaluating `antd`, `@refinedev/*`, and `@testing-library/*` in every isolated worker context.
  - **7%** is spent running `src/test/setup.ts` (`@testing-library/jest-dom/vitest`, `@testing-library/react`) on all 230 files.
  - **36%** is test execution dominated by Ant Design form and table tests typing character-by-character with `@testing-library/user-event` (`delay: 0` macrotask per keystroke) while `Form.useWatch` + `useSaveReady` re-validates the whole form on every character.
- Because slow component tests hit Vitest's 5s default `testTimeout` under CPU contention, five test files raise `testTimeout` to `15s`–`20s` and `.github/workflows/ci.yml` caps Vitest at `--maxWorkers=2`.

## Facts (verified 2026-12-22)

1. `vite.config.ts` lines 13–19 configure Vitest globally for all files:
   ```ts
   test: {
     environment: 'jsdom',
     include: ['src/**/*.test.{ts,tsx}'],
     setupFiles: ['./src/test/setup.ts'],
     globals: false,
   },
   ```
   With no `pool` or `isolate` override, Vitest 5.1.1 defaults to `pool: 'forks'` and `isolate: true`.
2. `tsconfig.node.json` line 21 includes only `["vite.config.ts"]`.
3. `src/test/setup.ts` lines 1–9 import `@testing-library/jest-dom/vitest`, `cleanup` from `@testing-library/react`, and define `afterEach(() => { cleanup(); vi.clearAllMocks() })`.
4. Out of 107 `*.test.ts` files under `src/`, only 5 touch DOM, `localStorage`, `window`, or React `renderHook`:
   - `src/shared/theme/themeStore.test.ts` (uses `localStorage`; resets via `setThemePreference('auto')` in `beforeEach`)
   - `src/shared/theme/themeMode.test.ts` (uses `localStorage`)
   - `src/app/providers/authProvider.test.ts` (reads `window.location.origin` on line 148)
   - `src/features/invoices/utils/printInvoiceHtml.test.ts` (uses `document` and `HTMLIFrameElement`)
   - `src/features/cleaning-jobs/hooks/useContactChannels.test.ts` (calls `renderHook` from `@testing-library/react`)
   The remaining 102 `.test.ts` files are pure JS/TS unit tests.
5. `@testing-library/user-event` (`14.6.13`) defaults to `delay: 0` (`node_modules/@testing-library/user-event/dist/esm/setup/setup.js` line 22), which schedules `setTimeout(resolve, 0)` after every API call and every typed character (`wait.js` lines 4–9). Passing `delay: null` to `userEvent.setup({ delay: null })` skips the `setTimeout` macrotask, and `setup()` binds `globalThis.document` at call time so `userEvent.setup({ delay: null })` must be called inside `beforeEach` (not once at module top level if `isolate: false` is used).
6. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` lines 39–40 call `Form.useWatch([], form)` and `useSaveReady(form, formValues)` (`src/features/cleaning-jobs/hooks/useSaveReady.ts` lines 12–29), running `form.validateFields({ validateOnly: true })` in a `useEffect` on every keystroke. `src/features/invoices/components/InvoiceForm.tsx` line 125 also calls `Form.useWatch((all: InvoiceFormValues) => all, form)`.
7. Five test files override Vitest's 5s default timeout:
   - `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx` line 11 (`vi.setConfig({ testTimeout: 20_000 })`)
   - `src/features/invoices/components/InvoiceForm.test.tsx` line 15 (`vi.setConfig({ testTimeout: 20_000 })`)
   - `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx` line 11 (`vi.setConfig({ testTimeout: 20_000 })`)
   - `src/features/companies/pages/CompanyForms.test.tsx` line 110 (`vi.setConfig({ testTimeout: 20_000 })`)
   - `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx` line 148 (`, 15000`)
8. `node_modules/antd/es/theme/interface/seeds.d.ts` line 226 defines `motion: boolean` on `SeedToken`, so `<ConfigProvider theme={{ token: { motion: false } }}>` disables Ant Design motion transitions in tests.
9. `.github/workflows/ci.yml` lines 72–75 run:
   ```yaml
      - name: Unit and component tests (offline)
        # Capped at 2 workers: with default parallelism, component tests hit the 5s default timeout
        # under load (the cleaning-jobs page tests). Keep this cap until those tests are fixed.
        run: pnpm test -- --maxWorkers=2
   ```
10. `AGENTS.md` requires tests to pass without `.env.local` (`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`) and Prettier/ESLint to pass on all touched files (`pnpm lint && pnpm typecheck && pnpm format:check`).

## Decisions already made (do not reopen)

- **Fix slow tests first (Phase 1), then reconfigure Vitest (Phase 2), then lift the CI worker cap (Phase 3).** Removing `vi.setConfig({ testTimeout: 20_000 })` in Phase 1 ensures timeouts do not bleed across files when `isolate: false` is enabled in Phase 2, and ensures CI never hits 5s timeouts under parallel load.
- **Keep `userEvent.type` where per-keystroke behavior is under test** (e.g., uppercasing `Country code` as typed, client search dropdown filtering, `{Enter}` submit); replace bulk `<Input>` text-filling in setup helpers (`fillRequired`, `fillMinimum`, `saves a new client...`, `saves a new contact...`, `keeps Preview in Google Maps disabled...`) with `fireEvent.change(el, { target: { value } })`. Keep `user.type` (with `delay: null`) on `<InputNumber>` fields (`spinbutton` / short numbers) so Ant Design `InputNumber` parsing behavior stays identical.
- **Keep `useContactChannels.test.ts` and the other 4 DOM `.test.ts` filenames unchanged** (preserving `AGENTS.md`'s `<file>.test.ts` naming rule) by listing them explicitly in the `dom` Vitest project's `include` and the `unit` project's `exclude`.
- **Use inline `test.projects` inside `vite.config.ts` (`extends: true`, `pool: 'threads'`)** so `tsconfig.node.json` stays unchanged and `sharedViteServer` reuses one Vite transform cache:
  - `unit`: `environment: 'node'`, `isolate: false`, no DOM `setupFiles`.
  - `dom`: `environment: 'jsdom'`, `isolate: true`, `setupFiles: ['./src/test/setup.ts']` (DOM component tests use file-local `vi.mock(...)` stubs that collide across files under `isolate: false`).
- **Harden `src/test/setup.ts` and `src/shared/theme/themeStore.test.ts` for `isolate: false`:** reset `localStorage`, `document.body.innerHTML`, `document.title`, `vi.useRealTimers()`, `vi.restoreAllMocks()`, and `themeStore` state in `afterEach`.

### Open questions (do not block)

- Whether `pool: 'threads'` with `isolate: false` or `pool: 'forks'` with `isolate: false` is faster on `ubuntu-latest`. Start with `pool: 'threads'` as specified below; only revisit if a Gate fails.

## Out of scope

- Refactoring production form components (`CleaningJobCreate`, `InvoiceForm`, `CleaningJobList`) or `useSaveReady`.
- Switching from `jsdom` to `happy-dom`.
- Modifying E2E tests (`e2e/`), pgTAP tests (`supabase/tests/`), Deno tests (`supabase/functions/`), or `tsconfig.node.json`.

---

## Steps

0. **Baseline.** Verify a clean working tree (`git status --short`) and confirm offline tests currently pass without `.env.local`.

   **Gate:**
   ```bash
   git status --short && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/url/listsSyncWithLocation.test.ts
   ```
   **Expect:** Empty `git status --short`, and `listsSyncWithLocation.test.ts` passes (`1 passed`). If `git status --short` is non-empty or the test fails, **stop and report**.

---

### Phase 1 — Speed up slow Ant Design form and list tests

1. **Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`.**
   - Import `ConfigProvider` from `antd`, replace global `userEvent.*` with per-test `user = userEvent.setup({ delay: null })` in `beforeEach`, wrap renders in `renderCreate()`, use `fireEvent.change` for bulk `<Input>` fields in the new-client and new-contact/property tests, and remove `vi.setConfig({ testTimeout: 20_000 })`.

   Find:
   ```ts
   import { fireEvent, render, screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import type { Dayjs } from 'dayjs'
   import type { ReactNode } from 'react'
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
   import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

   // These tests type through whole forms, which takes longer than the 5s default when the suite runs
   // in parallel on a loaded machine (CI). Each test gets 20s.
   vi.setConfig({ testTimeout: 20_000 })
   ```
   Replace with:
   ```ts
   import { fireEvent, render, screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import { ConfigProvider } from 'antd'
   import type { Dayjs } from 'dayjs'
   import type { ReactNode } from 'react'
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
   import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'
   ```

   Find:
   ```ts
   beforeEach(() => {
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: false })
     zone.loaded = true
   })

   async function choose(label: string, option: string) {
     await userEvent.click(screen.getByLabelText(label))
     await userEvent.click(await screen.findByTitle(option, {}, { timeout: 4000 }))
   }

   async function fillRequiredFields() {
     fireEvent.change(screen.getByLabelText('Date and time'), {
       target: { value: '2026-12-01T09:00' },
     })
     await choose('Company', 'The Tidy Team')
     await choose('Cleaning type', 'Deep')
     await choose('Client', 'Xavier Ashby')
     await vi.waitFor(() => {
       expect(screen.getByLabelText('Contact')).toBeEnabled()
     })
     await choose('Contact', 'Pat Lee · 780-555-0100')
     await choose('Property', '12 Maple Ridge Crescent, Edmonton, AB')
     await userEvent.type(screen.getByLabelText('Estimated hours'), '3')
     await userEvent.type(screen.getByLabelText('Rate (CAD)'), '150')
   }

   /** The date, company, cleaning type, hours and rate, but no client. */
   async function fillBasics() {
     fireEvent.change(screen.getByLabelText('Date and time'), {
       target: { value: '2026-12-01T09:00' },
     })
     await choose('Company', 'The Tidy Team')
     await choose('Cleaning type', 'Deep')
     await userEvent.type(screen.getByLabelText('Estimated hours'), '3')
     await userEvent.type(screen.getByLabelText('Rate (CAD)'), '150')
   }
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: false })
     zone.loaded = true
   })

   function renderCreate() {
     return render(
       <ConfigProvider theme={{ token: { motion: false } }}>
         <CleaningJobCreate />
       </ConfigProvider>,
     )
   }

   async function choose(label: string, option: string) {
     await user.click(screen.getByLabelText(label))
     await user.click(await screen.findByTitle(option, {}, { timeout: 4000 }))
   }

   async function fillRequiredFields() {
     fireEvent.change(screen.getByLabelText('Date and time'), {
       target: { value: '2026-12-01T09:00' },
     })
     await choose('Company', 'The Tidy Team')
     await choose('Cleaning type', 'Deep')
     await choose('Client', 'Xavier Ashby')
     await vi.waitFor(() => {
       expect(screen.getByLabelText('Contact')).toBeEnabled()
     })
     await choose('Contact', 'Pat Lee · 780-555-0100')
     await choose('Property', '12 Maple Ridge Crescent, Edmonton, AB')
     await user.type(screen.getByLabelText('Estimated hours'), '3')
     await user.type(screen.getByLabelText('Rate (CAD)'), '150')
   }

   /** The date, company, cleaning type, hours and rate, but no client. */
   async function fillBasics() {
     fireEvent.change(screen.getByLabelText('Date and time'), {
       target: { value: '2026-12-01T09:00' },
     })
     await choose('Company', 'The Tidy Team')
     await choose('Cleaning type', 'Deep')
     await user.type(screen.getByLabelText('Estimated hours'), '3')
     await user.type(screen.getByLabelText('Rate (CAD)'), '150')
   }
   ```

   Find:
   ```ts
   describe('CleaningJobCreate: save', () => {
     it('keeps Save disabled until every required field is valid', async () => {
       render(<CleaningJobCreate />)
       expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('saves once with the form values as the payload, with no cleaners assigned', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual(EXPECTED_PAYLOAD)
     })

     it('starts one save for a double click', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.dblClick(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       // Give a second submit time to arrive before checking the count again.
       await new Promise((resolve) => {
         setTimeout(resolve, 300)
       })
       expect(createJob).toHaveBeenCalledTimes(1)
     })

     it('sends the assigned cleaners', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await userEvent.click(screen.getByText('Zed Adams'))
       await userEvent.click(screen.getByRole('button', { name: /Add/ }))
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, cleaner_ids: ['z1'] })
     })

     it('shows a message and goes to the list after a successful save', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as { onSuccess: () => void }
       options.onSuccess()
       expect(messageSuccess).toHaveBeenCalledWith('Cleaning job created')
       expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
     })

     it('shows the error and stays on the form with its values when the save fails', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as { onError: (error: Error) => void }
       options.onError(new JobSaveError('Client does not belong to this company', '23503'))
       expect(messageError).toHaveBeenCalledWith('Client does not belong to this company')
       expect(navigate).not.toHaveBeenCalled()
       expect(screen.getByLabelText('Estimated hours')).toHaveValue('3')
     })

     it('says why Save is off, and stops saying it once the form is valid', async () => {
       render(<CleaningJobCreate />)
       expect(screen.getByRole('status')).toHaveTextContent('Fill in the required fields to save.')
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       expect(screen.queryByRole('status')).toBeNull()
     })

     it('keeps Save off until the time zone has loaded', async () => {
       zone.loaded = false
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
       zone.loaded = true
       // Any edit re-renders the page, which reads the time zone again.
       await userEvent.type(screen.getByLabelText('Notes'), 'x')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('lets the user save again after a failed save', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as {
         onError: (error: Error) => void
         onSettled: () => void
       }
       options.onError(new JobSaveError('Client does not belong to this company', '23503'))
       options.onSettled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(2)
       })
     })

     it('saves a new client with its contact and property', async () => {
       render(<CleaningJobCreate />)
       await fillBasics()
       await userEvent.type(screen.getByLabelText('Client'), 'Mary Ann Smith')
       await userEvent.click(await screen.findByRole('button', { name: /New client/ }))
       await userEvent.clear(screen.getByLabelText('First name'))
       await userEvent.type(screen.getByLabelText('First name'), 'Mary Ann')
       await userEvent.clear(screen.getByLabelText('Last name'))
       await userEvent.type(screen.getByLabelText('Last name'), 'Smith')
       await userEvent.type(screen.getByLabelText('Contact number'), '780-555-0166')
       await choose('Property type', 'House')
       await userEvent.type(screen.getByLabelText('Square feet'), '1200')
       await userEvent.type(screen.getByLabelText('Address line 1'), '9 New St')
       await userEvent.type(screen.getByLabelText('City'), 'Edmonton')
       await userEvent.type(screen.getByLabelText('Province / state'), 'AB')
       await userEvent.type(screen.getByLabelText('Postal code'), 'T5J 0N3')
       await userEvent.type(screen.getByLabelText('Country code'), 'ca')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   ```
   Replace with:
   ```ts
   describe('CleaningJobCreate: save', () => {
     it('keeps Save disabled until every required field is valid', async () => {
       renderCreate()
       expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('saves once with the form values as the payload, with no cleaners assigned', async () => {
       renderCreate()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual(EXPECTED_PAYLOAD)
     })

     it('starts one save for a double click', async () => {
       renderCreate()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.dblClick(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       // Give a second submit time to arrive before checking the count again.
       await new Promise((resolve) => {
         setTimeout(resolve, 300)
       })
       expect(createJob).toHaveBeenCalledTimes(1)
     })

     it('sends the assigned cleaners', async () => {
       renderCreate()
       await fillRequiredFields()
       await user.click(screen.getByText('Zed Adams'))
       await user.click(screen.getByRole('button', { name: /Add/ }))
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, cleaner_ids: ['z1'] })
     })

     it('shows a message and goes to the list after a successful save', async () => {
       renderCreate()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as { onSuccess: () => void }
       options.onSuccess()
       expect(messageSuccess).toHaveBeenCalledWith('Cleaning job created')
       expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
     })

     it('shows the error and stays on the form with its values when the save fails', async () => {
       renderCreate()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as { onError: (error: Error) => void }
       options.onError(new JobSaveError('Client does not belong to this company', '23503'))
       expect(messageError).toHaveBeenCalledWith('Client does not belong to this company')
       expect(navigate).not.toHaveBeenCalled()
       expect(screen.getByLabelText('Estimated hours')).toHaveValue('3')
     })

     it('says why Save is off, and stops saying it once the form is valid', async () => {
       renderCreate()
       expect(screen.getByRole('status')).toHaveTextContent('Fill in the required fields to save.')
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       expect(screen.queryByRole('status')).toBeNull()
     })

     it('keeps Save off until the time zone has loaded', async () => {
       zone.loaded = false
       renderCreate()
       await fillRequiredFields()
       expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
       zone.loaded = true
       // Any edit re-renders the page, which reads the time zone again.
       await user.type(screen.getByLabelText('Notes'), 'x')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('lets the user save again after a failed save', async () => {
       renderCreate()
       await fillRequiredFields()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })

       const options = createJob.mock.calls[0]?.[1] as {
         onError: (error: Error) => void
         onSettled: () => void
       }
       options.onError(new JobSaveError('Client does not belong to this company', '23503'))
       options.onSettled()
       await user.click(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(2)
       })
     })

     it('saves a new client with its contact and property', async () => {
       renderCreate()
       await fillBasics()
       await user.type(screen.getByLabelText('Client'), 'Mary Ann Smith')
       await user.click(await screen.findByRole('button', { name: /New client/ }))
       fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Mary Ann' } })
       fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Smith' } })
       fireEvent.change(screen.getByLabelText('Contact number'), {
         target: { value: '780-555-0166' },
       })
       await choose('Property type', 'House')
       await user.type(screen.getByLabelText('Square feet'), '1200')
       fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '9 New St' } })
       fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
       fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
       fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
       fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'ca' } })
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
   ```

   Find:
   ```ts
     it('saves a new contact and a new property under the existing client', async () => {
       render(<CleaningJobCreate />)
       await fillBasics()
       await choose('Client', 'Xavier Ashby')
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeEnabled()
       })
       await userEvent.click(screen.getByLabelText('Contact'))
       await userEvent.click(await screen.findByRole('button', { name: /New contact/ }))
       await userEvent.clear(screen.getByLabelText('First name'))
       await userEvent.type(screen.getByLabelText('First name'), 'Nia')
       await userEvent.clear(screen.getByLabelText('Last name'))
       await userEvent.type(screen.getByLabelText('Last name'), 'Fox')
       await userEvent.type(screen.getByLabelText('Contact number'), '780-555-0177')
       await userEvent.click(screen.getByLabelText('Property'))
       await userEvent.click(await screen.findByRole('button', { name: /New property/ }))
       await choose('Property type', 'House')
       await userEvent.type(screen.getByLabelText('Square feet'), '900')
       await userEvent.type(screen.getByLabelText('Address line 1'), '44 Side St')
       await userEvent.type(screen.getByLabelText('City'), 'Edmonton')
       await userEvent.type(screen.getByLabelText('Province / state'), 'AB')
       await userEvent.type(screen.getByLabelText('Postal code'), 'T5J 0N3')
       await userEvent.type(screen.getByLabelText('Country code'), 'CA')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   ```
   Replace with:
   ```ts
     it('saves a new contact and a new property under the existing client', async () => {
       renderCreate()
       await fillBasics()
       await choose('Client', 'Xavier Ashby')
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeEnabled()
       })
       await user.click(screen.getByLabelText('Contact'))
       await user.click(await screen.findByRole('button', { name: /New contact/ }))
       fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Nia' } })
       fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Fox' } })
       fireEvent.change(screen.getByLabelText('Contact number'), {
         target: { value: '780-555-0177' },
       })
       await user.click(screen.getByLabelText('Property'))
       await user.click(await screen.findByRole('button', { name: /New property/ }))
       await choose('Property type', 'House')
       await user.type(screen.getByLabelText('Square feet'), '900')
       fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '44 Side St' } })
       fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
       fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
       fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
       fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'CA' } })
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
   ```

   Find:
   ```ts
     it('sends the pets typed in the Pets field', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await userEvent.type(screen.getByLabelText('Pets'), 'Two dogs')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, pets: 'Two dogs' })
     })

     it('shows Save as loading while the save is running', () => {
       useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: true })
       render(<CleaningJobCreate />)
       expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-loading', 'true')
     })

     it('sends recurring_type_id when a recurring type is chosen', async () => {
       render(<CleaningJobCreate />)
       await fillRequiredFields()
       await choose('Recurring', 'Weekly')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   ```
   Replace with:
   ```ts
     it('sends the pets typed in the Pets field', async () => {
       renderCreate()
       await fillRequiredFields()
       fireEvent.change(screen.getByLabelText('Pets'), { target: { value: 'Two dogs' } })
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(createJob).toHaveBeenCalledTimes(1)
       })
       expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, pets: 'Two dogs' })
     })

     it('shows Save as loading while the save is running', () => {
       useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: true })
       renderCreate()
       expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-loading', 'true')
     })

     it('sends recurring_type_id when a recurring type is chosen', async () => {
       renderCreate()
       await fillRequiredFields()
       await choose('Recurring', 'Weekly')
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
       await user.click(screen.getByRole('button', { name: 'Save' }))
   ```

2. **Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`.**

   Find:
   ```ts
   import { render, screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import type { ReactNode } from 'react'
   ```
   Replace with:
   ```ts
   import { fireEvent, render, screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import { ConfigProvider } from 'antd'
   import type { ReactNode } from 'react'
   ```

   Find:
   ```ts
   beforeEach(() => {
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     // No clients at all, so any client search finds nothing and offers to enroll a new client.
     useInfiniteList.mockImplementation(() => ({
       query: {
         data: { pages: [{ data: [] }] },
         hasNextPage: false,
         isFetchingNextPage: false,
         isFetching: false,
         fetchNextPage: vi.fn(),
       },
     }))
   })

   async function enroll(name: string) {
     await userEvent.type(screen.getByLabelText('Client'), name)
     await userEvent.click(await screen.findByRole('button', { name: /New client/ }))
   }

   describe('CleaningJobCreate: new client', () => {
     it('offers a New client item in the client dropdown', async () => {
       render(<CleaningJobCreate />)
       await userEvent.type(screen.getByLabelText('Client'), 'Acme Corp')
       expect(await screen.findByRole('button', { name: /New client/ })).toBeInTheDocument()
     })

     it('splits the typed name into first and last name and shows the new-client fields', async () => {
       render(<CleaningJobCreate />)
       await enroll('Acme Corp')
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     // No clients at all, so any client search finds nothing and offers to enroll a new client.
     useInfiniteList.mockImplementation(() => ({
       query: {
         data: { pages: [{ data: [] }] },
         hasNextPage: false,
         isFetchingNextPage: false,
         isFetching: false,
         fetchNextPage: vi.fn(),
       },
     }))
   })

   function renderCreate() {
     return render(
       <ConfigProvider theme={{ token: { motion: false } }}>
         <CleaningJobCreate />
       </ConfigProvider>,
     )
   }

   async function enroll(name: string) {
     await user.type(screen.getByLabelText('Client'), name)
     await user.click(await screen.findByRole('button', { name: /New client/ }))
   }

   describe('CleaningJobCreate: new client', () => {
     it('offers a New client item in the client dropdown', async () => {
       renderCreate()
       await user.type(screen.getByLabelText('Client'), 'Acme Corp')
       expect(await screen.findByRole('button', { name: /New client/ })).toBeInTheDocument()
     })

     it('splits the typed name into first and last name and shows the new-client fields', async () => {
       renderCreate()
       await enroll('Acme Corp')
   ```

   Find:
   ```ts
     it('puts a single typed word in the first name and asks for the last name', async () => {
       render(<CleaningJobCreate />)
       await enroll('Acme')
       expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
       expect(screen.getByLabelText('Last name')).toHaveValue('')
     })

     it('upper-cases the country code as it is typed', async () => {
       render(<CleaningJobCreate />)
       await enroll('Acme Corp')
       await userEvent.type(await screen.findByLabelText('Country code'), 'ca')
       expect(screen.getByLabelText('Country code')).toHaveValue('CA')
     })

     it('keeps Preview in Google Maps disabled until the address is complete, then opens the map', async () => {
       const open = vi.spyOn(window, 'open').mockImplementation(() => null)
       render(<CleaningJobCreate />)
       await enroll('Acme Corp')

       const preview = await screen.findByRole('button', { name: /Preview in Google Maps/ })
       expect(preview).toBeDisabled()

       await userEvent.type(screen.getByLabelText('Address line 1'), '1 Main St')
       await userEvent.type(screen.getByLabelText('City'), 'Edmonton')
       await userEvent.type(screen.getByLabelText('Province / state'), 'AB')
       await userEvent.type(screen.getByLabelText('Postal code'), 'T5J 0N3')
       expect(preview).toBeDisabled()
       await userEvent.type(screen.getByLabelText('Country code'), 'ca')
       await vi.waitFor(() => {
         expect(preview).toBeEnabled()
       })

       await userEvent.click(preview)
       expect(open).toHaveBeenCalledWith(
         'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
         '_blank',
         'noopener,noreferrer',
       )
       open.mockRestore()
       // Types eight fields, so it needs more than the default 5 seconds when the suite runs in parallel.
     }, 15000)

     it('returns to the existing-client fields when "Use an existing client" is clicked', async () => {
       render(<CleaningJobCreate />)
       await enroll('Acme Corp')
       await userEvent.click(await screen.findByRole('button', { name: /Use an existing client/ }))
   ```
   Replace with:
   ```ts
     it('puts a single typed word in the first name and asks for the last name', async () => {
       renderCreate()
       await enroll('Acme')
       expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
       expect(screen.getByLabelText('Last name')).toHaveValue('')
     })

     it('upper-cases the country code as it is typed', async () => {
       renderCreate()
       await enroll('Acme Corp')
       await user.type(await screen.findByLabelText('Country code'), 'ca')
       expect(screen.getByLabelText('Country code')).toHaveValue('CA')
     })

     it('keeps Preview in Google Maps disabled until the address is complete, then opens the map', async () => {
       const open = vi.spyOn(window, 'open').mockImplementation(() => null)
       renderCreate()
       await enroll('Acme Corp')

       const preview = await screen.findByRole('button', { name: /Preview in Google Maps/ })
       expect(preview).toBeDisabled()

       fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '1 Main St' } })
       fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Edmonton' } })
       fireEvent.change(screen.getByLabelText('Province / state'), { target: { value: 'AB' } })
       fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: 'T5J 0N3' } })
       expect(preview).toBeDisabled()
       fireEvent.change(screen.getByLabelText('Country code'), { target: { value: 'ca' } })
       await vi.waitFor(() => {
         expect(preview).toBeEnabled()
       })

       await user.click(preview)
       expect(open).toHaveBeenCalledWith(
         'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
         '_blank',
         'noopener,noreferrer',
       )
       open.mockRestore()
     })

     it('returns to the existing-client fields when "Use an existing client" is clicked', async () => {
       renderCreate()
       await enroll('Acme Corp')
       await user.click(await screen.findByRole('button', { name: /Use an existing client/ }))
   ```

   Find:
   ```ts
     async function chooseClient() {
       await userEvent.click(screen.getByLabelText('Client'))
       await userEvent.click(await screen.findByTitle('Xavier Ashby'))
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeEnabled()
       })
     }

     it('adds a new contact from the Contact dropdown, and returns to the picker', async () => {
       render(<CleaningJobCreate />)
       await chooseClient()
       await userEvent.click(screen.getByLabelText('Contact'))
       await userEvent.click(await screen.findByRole('button', { name: /New contact/ }))

       // Prefilled from the chosen client's name.
       expect(await screen.findByLabelText('First name')).toHaveValue('Xavier')
       expect(screen.getByLabelText('Last name')).toHaveValue('Ashby')
       expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
       expect(screen.queryByLabelText('Contact')).not.toBeInTheDocument()
       // The client stays chosen, and the property picker is still there.
       expect(screen.getByLabelText('Property')).toBeEnabled()

       await userEvent.click(screen.getByRole('button', { name: /Pick an existing contact/ }))
       expect(await screen.findByLabelText('Contact')).toBeEnabled()
       expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
     })

     it('previews the chosen existing property in Google Maps', async () => {
       const open = vi.spyOn(window, 'open').mockImplementation(() => null)
       render(<CleaningJobCreate />)
       await chooseClient()
       const preview = screen.getByRole('button', { name: /Preview in Google Maps/ })
       expect(preview).toBeDisabled()

       await userEvent.click(screen.getByLabelText('Property'))
       await userEvent.click(await screen.findByTitle('1 Main St, Edmonton, AB'))
       await vi.waitFor(() => {
         expect(preview).toBeEnabled()
       })

       await userEvent.click(preview)
       expect(open).toHaveBeenCalledWith(
         'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB',
         '_blank',
         'noopener,noreferrer',
       )
       open.mockRestore()
     })

     it('adds a new property from the Property dropdown, and returns to the picker', async () => {
       render(<CleaningJobCreate />)
       await chooseClient()
       await userEvent.click(screen.getByLabelText('Property'))
       await userEvent.click(await screen.findByRole('button', { name: /New property/ }))

       expect(await screen.findByLabelText('Address line 1')).toBeInTheDocument()
       expect(screen.getByLabelText('Square feet')).toBeInTheDocument()
       expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeDisabled()
       expect(screen.queryByLabelText('Property')).not.toBeInTheDocument()
       // The contact picker is unchanged.
       expect(screen.getByLabelText('Contact')).toBeEnabled()

       await userEvent.click(screen.getByRole('button', { name: /Pick an existing property/ }))
       expect(await screen.findByLabelText('Property')).toBeEnabled()
       expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
     })
   ```
   Replace with:
   ```ts
     async function chooseClient() {
       await user.click(screen.getByLabelText('Client'))
       await user.click(await screen.findByTitle('Xavier Ashby'))
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeEnabled()
       })
     }

     it('adds a new contact from the Contact dropdown, and returns to the picker', async () => {
       renderCreate()
       await chooseClient()
       await user.click(screen.getByLabelText('Contact'))
       await user.click(await screen.findByRole('button', { name: /New contact/ }))

       // Prefilled from the chosen client's name.
       expect(await screen.findByLabelText('First name')).toHaveValue('Xavier')
       expect(screen.getByLabelText('Last name')).toHaveValue('Ashby')
       expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
       expect(screen.queryByLabelText('Contact')).not.toBeInTheDocument()
       // The client stays chosen, and the property picker is still there.
       expect(screen.getByLabelText('Property')).toBeEnabled()

       await user.click(screen.getByRole('button', { name: /Pick an existing contact/ }))
       expect(await screen.findByLabelText('Contact')).toBeEnabled()
       expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
     })

     it('previews the chosen existing property in Google Maps', async () => {
       const open = vi.spyOn(window, 'open').mockImplementation(() => null)
       renderCreate()
       await chooseClient()
       const preview = screen.getByRole('button', { name: /Preview in Google Maps/ })
       expect(preview).toBeDisabled()

       await user.click(screen.getByLabelText('Property'))
       await user.click(await screen.findByTitle('1 Main St, Edmonton, AB'))
       await vi.waitFor(() => {
         expect(preview).toBeEnabled()
       })

       await user.click(preview)
       expect(open).toHaveBeenCalledWith(
         'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB',
         '_blank',
         'noopener,noreferrer',
       )
       open.mockRestore()
     })

     it('adds a new property from the Property dropdown, and returns to the picker', async () => {
       renderCreate()
       await chooseClient()
       await user.click(screen.getByLabelText('Property'))
       await user.click(await screen.findByRole('button', { name: /New property/ }))

       expect(await screen.findByLabelText('Address line 1')).toBeInTheDocument()
       expect(screen.getByLabelText('Square feet')).toBeInTheDocument()
       expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeDisabled()
       expect(screen.queryByLabelText('Property')).not.toBeInTheDocument()
       // The contact picker is unchanged.
       expect(screen.getByLabelText('Contact')).toBeEnabled()

       await user.click(screen.getByRole('button', { name: /Pick an existing property/ }))
       expect(await screen.findByLabelText('Property')).toBeEnabled()
       expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
     })
   ```

3. **Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`.**

   Find:
   ```ts
   beforeEach(() => {
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     useInfiniteList.mockImplementation((args: { resource: string }) => ({
       query: {
         data: { pages: [{ data: RECORDS[args.resource] ?? [] }] },
         hasNextPage: false,
         isFetchingNextPage: false,
         isFetching: false,
         fetchNextPage: vi.fn(),
       },
     }))
   })

   async function choose(label: string, option: string) {
     await userEvent.click(screen.getByLabelText(label))
     await userEvent.click(await screen.findByTitle(option))
   }
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     useSelect.mockImplementation((args: { resource: string }) => ({
       selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
     }))
     useInfiniteList.mockImplementation((args: { resource: string }) => ({
       query: {
         data: { pages: [{ data: RECORDS[args.resource] ?? [] }] },
         hasNextPage: false,
         isFetchingNextPage: false,
         isFetching: false,
         fetchNextPage: vi.fn(),
       },
     }))
   })

   async function choose(label: string, option: string) {
     await user.click(screen.getByLabelText(label))
     await user.click(await screen.findByTitle(option))
   }
   ```

   Find:
   ```ts
       await userEvent.click(clear)
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeDisabled()
       })
       expect(screen.getByLabelText('Property')).toBeDisabled()
       expect(screen.getByText('Search client by name')).toBeInTheDocument()
     })

     it('sends the typed text to the server, and drops it when the dropdown closes', async () => {
       render(<CleaningJobCreate />)
       await userEvent.click(screen.getByLabelText('Client'))
       await userEvent.type(screen.getByLabelText('Client'), 'Ash')
       await vi.waitFor(() => {
         expect(lastListArgsFor('clients')?.filters).toEqual([
           { field: 'name', operator: 'contains', value: 'Ash' },
         ])
       })
       // Click outside the select, which closes the dropdown the way a user does.
       await userEvent.click(document.body)
   ```
   Replace with:
   ```ts
       await user.click(clear)
       await vi.waitFor(() => {
         expect(screen.getByLabelText('Contact')).toBeDisabled()
       })
       expect(screen.getByLabelText('Property')).toBeDisabled()
       expect(screen.getByText('Search client by name')).toBeInTheDocument()
     })

     it('sends the typed text to the server, and drops it when the dropdown closes', async () => {
       render(<CleaningJobCreate />)
       await user.click(screen.getByLabelText('Client'))
       await user.type(screen.getByLabelText('Client'), 'Ash')
       await vi.waitFor(() => {
         expect(lastListArgsFor('clients')?.filters).toEqual([
           { field: 'name', operator: 'contains', value: 'Ash' },
         ])
       })
       // Click outside the select, which closes the dropdown the way a user does.
       await user.click(document.body)
   ```

4. **Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`.**

   Find:
   ```ts
   // These tests type through a whole form, which takes longer than the 5s default under parallel load.
   vi.setConfig({ testTimeout: 20_000 })
   ```
   Replace with:
   ```ts
   ```

   Find:
   ```ts
   beforeEach(() => {
     vi.mocked(updateCleaningJob).mockReset()
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     vi.mocked(updateCleaningJob).mockReset()
   ```

   Find:
   ```ts
     it('saves the change with update_cleaning_job, then shows a message and goes to the list', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   ```
   Replace with:
   ```ts
     it('saves the change with update_cleaning_job, then shows a message and goes to the list', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.click(screen.getByRole('button', { name: 'Save' }))
   ```

   Find:
   ```ts
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(messageError).toHaveBeenCalledWith(
           'Some cleaners do not work for this company. Remove them and try again.',
         )
       })
       expect(navigate).not.toHaveBeenCalled()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('shows the permission message for a refused edit', async () => {
       vi.mocked(updateCleaningJob).mockRejectedValueOnce(new JobSaveError('x', '42501'))
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(messageError).toHaveBeenCalledWith(
           'You do not have permission to change cleaning jobs.',
         )
       })
     })

     it('starts one save for two quick clicks', async () => {
       // The save stays in progress, so the second click arrives while the first is running.
       vi.mocked(updateCleaningJob).mockReturnValue(new Promise<string>(() => undefined))
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.dblClick(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       await new Promise((resolve) => {
         setTimeout(resolve, 300)
       })
       expect(updateCleaningJob).toHaveBeenCalledTimes(1)
     })

     it('shows the pets from the job and sends the edited text', async () => {
       render(<CleaningJobEdit />)
       expect(screen.getByLabelText('Pets')).toHaveValue('Two cats')
       await userEvent.clear(screen.getByLabelText('Pets'))
       await userEvent.type(screen.getByLabelText('Pets'), 'One dog')
       await waitForSaveEnabled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ pets: 'One dog' })
     })

     it('shows a cleaner who left the company as locked, and still sends their id', async () => {
       useList.mockReturnValue({ query: { isLoading: false }, result: { data: [] } })
       render(<CleaningJobEdit />)
       expect(screen.getByText('Amy In')).toBeInTheDocument()
       expect(screen.getByText('No longer with the company')).toBeInTheDocument()
       await waitForSaveEnabled()
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ cleaner_ids: ['k1'] })
     })

     it('runs post-Done checks instead of navigating immediately when status changes to Done', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.click(screen.getByLabelText('Status'))
       await userEvent.click(await screen.findByTitle('Done'))
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(runPostDoneChecks).toHaveBeenCalledWith('j1', {
           onComplete: expect.any(Function) as unknown,
         })
       })
       expect(navigate).not.toHaveBeenCalled()
     })

     it('sends recurring_type_id when a recurring type is chosen', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await userEvent.click(screen.getByLabelText('Recurring'))
       await userEvent.click(await screen.findByTitle('Weekly'))
       await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   ```
   Replace with:
   ```ts
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(messageError).toHaveBeenCalledWith(
           'Some cleaners do not work for this company. Remove them and try again.',
         )
       })
       expect(navigate).not.toHaveBeenCalled()
       await vi.waitFor(() => {
         expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
       })
     })

     it('shows the permission message for a refused edit', async () => {
       vi.mocked(updateCleaningJob).mockRejectedValueOnce(new JobSaveError('x', '42501'))
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(messageError).toHaveBeenCalledWith(
           'You do not have permission to change cleaning jobs.',
         )
       })
     })

     it('starts one save for two quick clicks', async () => {
       // The save stays in progress, so the second click arrives while the first is running.
       vi.mocked(updateCleaningJob).mockReturnValue(new Promise<string>(() => undefined))
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.dblClick(screen.getByRole('button', { name: 'Save' }))
       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       await new Promise((resolve) => {
         setTimeout(resolve, 300)
       })
       expect(updateCleaningJob).toHaveBeenCalledTimes(1)
     })

     it('shows the pets from the job and sends the edited text', async () => {
       render(<CleaningJobEdit />)
       expect(screen.getByLabelText('Pets')).toHaveValue('Two cats')
       await user.clear(screen.getByLabelText('Pets'))
       await user.type(screen.getByLabelText('Pets'), 'One dog')
       await waitForSaveEnabled()
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ pets: 'One dog' })
     })

     it('shows a cleaner who left the company as locked, and still sends their id', async () => {
       useList.mockReturnValue({ query: { isLoading: false }, result: { data: [] } })
       render(<CleaningJobEdit />)
       expect(screen.getByText('Amy In')).toBeInTheDocument()
       expect(screen.getByText('No longer with the company')).toBeInTheDocument()
       await waitForSaveEnabled()
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(updateCleaningJob).toHaveBeenCalledTimes(1)
       })
       expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ cleaner_ids: ['k1'] })
     })

     it('runs post-Done checks instead of navigating immediately when status changes to Done', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.click(screen.getByLabelText('Status'))
       await user.click(await screen.findByTitle('Done'))
       await user.click(screen.getByRole('button', { name: 'Save' }))

       await vi.waitFor(() => {
         expect(runPostDoneChecks).toHaveBeenCalledWith('j1', {
           onComplete: expect.any(Function) as unknown,
         })
       })
       expect(navigate).not.toHaveBeenCalled()
     })

     it('sends recurring_type_id when a recurring type is chosen', async () => {
       render(<CleaningJobEdit />)
       await waitForSaveEnabled()
       await user.click(screen.getByLabelText('Recurring'))
       await user.click(await screen.findByTitle('Weekly'))
       await user.click(screen.getByRole('button', { name: 'Save' }))
   ```

5. **Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`.**

   Find:
   ```ts
   import { App } from 'antd'
   ```
   Replace with:
   ```ts
   import { App, ConfigProvider } from 'antd'
   ```

   Find:
   ```ts
   /** The list inside a router, opened at `url`. The list reads its query from the URL. */
   function renderList(url = '/cleaning-jobs') {
     return render(
       <App>
         <MemoryRouter initialEntries={[url]}>
           <CleaningJobList />
           <LocationProbe />
           <PathProbe />
         </MemoryRouter>
       </App>,
     )
   }

   function lastQuery(): CleaningJobQuery {
     const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
     return call[0]
   }

   beforeEach(() => {
     window.localStorage.clear()
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   /** The list inside a router, opened at `url`. The list reads its query from the URL. */
   function renderList(url = '/cleaning-jobs') {
     return render(
       <ConfigProvider theme={{ token: { motion: false } }}>
         <App>
           <MemoryRouter initialEntries={[url]}>
             <CleaningJobList />
             <LocationProbe />
             <PathProbe />
           </MemoryRouter>
         </App>
       </ConfigProvider>,
     )
   }

   function lastQuery(): CleaningJobQuery {
     const call = useCleaningJobs.mock.calls.at(-1) as [CleaningJobQuery, string, boolean]
     return call[0]
   }

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     window.localStorage.clear()
   ```

   In `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, replace every remaining `userEvent.setup()` with `userEvent.setup({ delay: null })` and every `await userEvent.` with `await user.`:
   - Find `    const user = userEvent.setup()` (10 occurrences) -> replace with `    const user = userEvent.setup({ delay: null })`
   - Find `await userEvent.` (20 occurrences) -> replace with `await user.`

6. **Edit `src/features/invoices/components/InvoiceForm.test.tsx`.**

   Find:
   ```ts
   import { render, screen, waitFor } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import dayjs from 'dayjs'
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import { InvoiceForm, SAVED_AND_PRINTED } from '@/features/invoices/components/InvoiceForm'
   import {
     DEFAULT_INVOICE_NOTES,
     DEFAULT_INVOICE_TERMS,
     newInvoiceValues,
     type InvoiceFormValues,
   } from '@/features/invoices/utils/invoiceForm'
   import { RpcError } from '@/features/invoices/utils/rpcError'

   // These tests type through a whole form, which takes longer than the 5s default under load.
   vi.setConfig({ testTimeout: 20_000 })
   ```
   Replace with:
   ```ts
   import { fireEvent, render, screen, waitFor } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import { ConfigProvider } from 'antd'
   import dayjs from 'dayjs'
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import { InvoiceForm, SAVED_AND_PRINTED } from '@/features/invoices/components/InvoiceForm'
   import {
     DEFAULT_INVOICE_NOTES,
     DEFAULT_INVOICE_TERMS,
     newInvoiceValues,
     type InvoiceFormValues,
   } from '@/features/invoices/utils/invoiceForm'
   import { RpcError } from '@/features/invoices/utils/rpcError'
   ```

   Find:
   ```ts
   function renderForm(
     props: Partial<{
       invoiceId: string | null
       expectedUpdatedAt: string | null
       initialValues: InvoiceFormValues
     }> = {},
   ) {
     return render(
       <InvoiceForm
         invoiceId={props.invoiceId ?? null}
         expectedUpdatedAt={props.expectedUpdatedAt ?? null}
         initialValues={props.initialValues ?? newInvoiceValues()}
       />,
     )
   }

   /** Picks a client and fills the first line, the least a new invoice needs. */
   async function fillMinimum() {
     await userEvent.click(screen.getByRole('combobox', { name: 'Client' }))
     await userEvent.click(await screen.findByTitle('Ellen Park'))
     await userEvent.type(screen.getByLabelText('Item 1 description'), 'Deep clean')
     await userEvent.type(screen.getByLabelText('Item 1 unit price'), '120')
   }

   beforeEach(() => {
     loaded.billing = TIDY_BILLING
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   function renderForm(
     props: Partial<{
       invoiceId: string | null
       expectedUpdatedAt: string | null
       initialValues: InvoiceFormValues
     }> = {},
   ) {
     return render(
       <ConfigProvider theme={{ token: { motion: false } }}>
         <InvoiceForm
           invoiceId={props.invoiceId ?? null}
           expectedUpdatedAt={props.expectedUpdatedAt ?? null}
           initialValues={props.initialValues ?? newInvoiceValues()}
         />
       </ConfigProvider>,
     )
   }

   /** Picks a client and fills the first line, the least a new invoice needs. */
   async function fillMinimum() {
     await user.click(screen.getByRole('combobox', { name: 'Client' }))
     await user.click(await screen.findByTitle('Ellen Park'))
     fireEvent.change(screen.getByLabelText('Item 1 description'), {
       target: { value: 'Deep clean' },
     })
     await user.type(screen.getByLabelText('Item 1 unit price'), '120')
   }

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     loaded.billing = TIDY_BILLING
   ```

   In `src/features/invoices/components/InvoiceForm.test.tsx`:
   - Find `await userEvent.` (40 occurrences across lines 258–605) -> replace with `await user.`
   - Find:
     ```ts
         await user.type(screen.getByLabelText('Item 1 customer'), 'Wren Whitcombe')
         await user.type(screen.getByLabelText('Item 1 service address'), '42 Oak Ave')
     ```
     Replace with:
     ```ts
         fireEvent.change(screen.getByLabelText('Item 1 customer'), {
           target: { value: 'Wren Whitcombe' },
         })
         fireEvent.change(screen.getByLabelText('Item 1 service address'), {
           target: { value: '42 Oak Ave' },
         })
     ```

7. **Edit `src/features/companies/pages/CompanyForms.test.tsx`.**

   Find:
   ```ts
   import { render, screen, waitFor, within } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import { Form } from 'antd'
   ```
   Replace with:
   ```ts
   import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'
   import { ConfigProvider, Form } from 'antd'
   ```

   Find:
   ```ts
   async function fillRequired(name = 'Sparkle Co') {
     await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), name)
     await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'hello@sparkle.example')
     await userEvent.type(
       screen.getByRole('textbox', { name: 'Invoice email' }),
       'accounts@sparkle.example',
     )
     await userEvent.type(screen.getByRole('spinbutton', { name: 'GST percent' }), '10')
     await userEvent.type(screen.getByRole('textbox', { name: 'Address line 1' }), '1 Main Street')
     await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Edmonton')
     await userEvent.type(screen.getByRole('textbox', { name: 'Province or state' }), 'AB')
     await userEvent.type(screen.getByRole('textbox', { name: 'Postal code' }), 'T5J 0A1')
     await userEvent.type(screen.getByRole('textbox', { name: 'Country code' }), 'CA')
   }

   async function save() {
     await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   }

   vi.setConfig({ testTimeout: 20_000 })

   beforeEach(() => {
     vi.clearAllMocks()
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   function renderCreate() {
     return render(
       <ConfigProvider theme={{ token: { motion: false } }}>
         <CompanyCreate />
       </ConfigProvider>,
     )
   }

   async function fillRequired(name = 'Sparkle Co') {
     fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: name } })
     fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
       target: { value: 'hello@sparkle.example' },
     })
     fireEvent.change(screen.getByRole('textbox', { name: 'Invoice email' }), {
       target: { value: 'accounts@sparkle.example' },
     })
     await user.type(screen.getByRole('spinbutton', { name: 'GST percent' }), '10')
     fireEvent.change(screen.getByRole('textbox', { name: 'Address line 1' }), {
       target: { value: '1 Main Street' },
     })
     fireEvent.change(screen.getByRole('textbox', { name: 'City' }), {
       target: { value: 'Edmonton' },
     })
     fireEvent.change(screen.getByRole('textbox', { name: 'Province or state' }), {
       target: { value: 'AB' },
     })
     fireEvent.change(screen.getByRole('textbox', { name: 'Postal code' }), {
       target: { value: 'T5J 0A1' },
     })
     fireEvent.change(screen.getByRole('textbox', { name: 'Country code' }), {
       target: { value: 'CA' },
     })
   }

   async function save() {
     await user.click(screen.getByRole('button', { name: 'Save' }))
   }

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     vi.clearAllMocks()
   ```

   In `src/features/companies/pages/CompanyForms.test.tsx`:
   - Find `render(<CompanyCreate />)` (6 occurrences) -> replace with `renderCreate()`
   - Find `await userEvent.` (8 occurrences) -> replace with `await user.`

8. **Edit `src/features/companies/pages/CompanyEdit.test.tsx`.**

   Find:
   ```ts
   async function save() {
     await userEvent.click(screen.getByRole('button', { name: 'Save' }))
   }

   beforeEach(() => {
     vi.clearAllMocks()
   ```
   Replace with:
   ```ts
   let user: ReturnType<typeof userEvent.setup>

   async function save() {
     await user.click(screen.getByRole('button', { name: 'Save' }))
   }

   beforeEach(() => {
     user = userEvent.setup({ delay: null })
     vi.clearAllMocks()
   ```

   In `src/features/companies/pages/CompanyEdit.test.tsx`:
   - Find `await userEvent.` (5 occurrences on lines 142, 173, 174, 212, 213) -> replace with `await user.`

   **Gate (Phase 1):**
   ```bash
   pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run --maxWorkers=2 src/features/cleaning-jobs/pages/ src/features/invoices/components/InvoiceForm.test.tsx src/features/companies/pages/
   ```
   **Expect:** `lint`, `typecheck`, and `format:check` exit 0 with no errors; all tests in those suites pass under the default 5s `testTimeout` (noticeably faster than before). If any test fails or times out, **stop and report**.

---

### Phase 2 — Split `unit` (`node`) vs `dom` (`jsdom`) Vitest projects and disable per-file isolation

9. **Harden `src/test/setup.ts` and `src/shared/theme/themeStore.test.ts` for `isolate: false`.**

   In `src/test/setup.ts`:
   Find:
   ```ts
   import { afterEach, vi } from 'vitest'

   afterEach(() => {
     cleanup()
     vi.clearAllMocks()
   })
   ```
   Replace with:
   ```ts
   import { afterAll, afterEach, vi } from 'vitest'

   afterEach(() => {
     cleanup()
     vi.clearAllMocks()
     vi.restoreAllMocks()
     vi.useRealTimers()
     window.localStorage.clear()
     document.body.innerHTML = ''
     document.title = ''
   })

   // Drain queued MessageChannel macrotasks (e.g. rc-overflow batching) before jsdom tears down `window`.
   afterAll(
     () =>
       new Promise<void>((resolve) => {
         if (typeof MessageChannel === 'undefined') {
           setTimeout(resolve, 0)
           return
         }
         const channel = new MessageChannel()
         channel.port1.onmessage = () => {
           channel.port1.close()
           setTimeout(resolve, 0)
         }
         channel.port2.postMessage(undefined)
       }),
   )
   ```

   In `src/shared/theme/themeStore.test.ts`:
   Find:
   ```ts
   import { beforeEach, describe, expect, it, vi } from 'vitest'
   import {
     getThemePreference,
     setThemePreference,
     subscribeThemePreference,
   } from '@/shared/theme/themeStore'
   import { THEME_STORAGE_KEY } from '@/shared/theme/themeMode'

   beforeEach(() => {
     localStorage.clear()
     setThemePreference('auto')
   })
   ```
   Replace with:
   ```ts
   import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
   import {
     getThemePreference,
     setThemePreference,
     subscribeThemePreference,
   } from '@/shared/theme/themeStore'
   import { THEME_STORAGE_KEY } from '@/shared/theme/themeMode'

   beforeEach(() => {
     localStorage.clear()
     setThemePreference('auto')
   })

   afterEach(() => {
     localStorage.clear()
     setThemePreference('auto')
   })
   ```

10. **Edit `vite.config.ts` to define `unit` (`node`, `isolate: false`) and `dom` (`jsdom`, `isolate: true`) projects with `pool: 'threads'`.**

    Find:
    ```ts
      test: {
        environment: 'jsdom',
        include: ['src/**/*.test.{ts,tsx}'],
        setupFiles: ['./src/test/setup.ts'],
        globals: false,
      },
    ```
    Replace with:
    ```ts
      test: {
        projects: [
          {
            extends: true,
            test: {
              name: 'unit',
              environment: 'node',
              pool: 'threads',
              isolate: false,
              globals: false,
              include: ['src/**/*.test.ts'],
              exclude: [
                'src/shared/theme/themeStore.test.ts',
                'src/shared/theme/themeMode.test.ts',
                'src/app/providers/authProvider.test.ts',
                'src/features/invoices/utils/printInvoiceHtml.test.ts',
                'src/features/cleaning-jobs/hooks/useContactChannels.test.ts',
              ],
            },
          },
          {
            extends: true,
            test: {
              name: 'dom',
              environment: 'jsdom',
              pool: 'threads',
              isolate: true,
              globals: false,
              include: [
                'src/**/*.test.tsx',
                'src/shared/theme/themeStore.test.ts',
                'src/shared/theme/themeMode.test.ts',
                'src/app/providers/authProvider.test.ts',
                'src/features/invoices/utils/printInvoiceHtml.test.ts',
                'src/features/cleaning-jobs/hooks/useContactChannels.test.ts',
              ],
              setupFiles: ['./src/test/setup.ts'],
            },
          },
        ],
      },
    ```

    **Gate (Phase 2):**
    ```bash
    pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run --maxWorkers=2 && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
    ```
    **Expect:** All 230 test files (1,085 tests) pass in both `--maxWorkers=2` and default-worker offline runs, `jsdom` is created only once per worker in the `dom` project (not 230 times), and `lint`, `typecheck`, and `format:check` exit 0. If any test fails due to cross-file state leakage or `threads` worker errors, **stop and report**.

---

### Phase 3 — Remove the `--maxWorkers=2` cap in GitHub CI

11. **Edit `.github/workflows/ci.yml`.**

    Find:
    ```yaml
          - name: Unit and component tests (offline)
            # Capped at 2 workers: with default parallelism, component tests hit the 5s default timeout
            # under load (the cleaning-jobs page tests). Keep this cap until those tests are fixed.
            run: pnpm test -- --maxWorkers=2
    ```
    Replace with:
    ```yaml
          - name: Unit and component tests (offline)
            run: pnpm test
    ```

    **Gate (Phase 3):**
    ```bash
    pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
    ```
    **Expect:** `lint`, `typecheck`, `format:check`, and the full offline `vitest run` pass cleanly. (After pushing a PR, verify the GitHub Actions `lint-and-unit` job passes on `ubuntu-latest`.)

---

### Phase 4 — Evaluate `happy-dom` for the `dom` project (benchmarked & rolled back)

12. **Trial `happy-dom` (`21.0.4`) on the `dom` project and compare against `jsdom`.**
    - Installed `happy-dom` (`21.0.4`) and switched `dom` in `vite.config.ts` from `environment: 'jsdom'` to `environment: 'happy-dom'`.
    - **Observed result:**
      - `jsdom` full offline run: **230 passed (230 files), 1,085 passed (1,085 tests)** in **`76.54s`** (`tests 39%`, `import 39%`, `environment 16%`, `setup 5%`, `transform 1%`).
      - `happy-dom` full offline run: **229 passed | 1 failed (230 files), 1,076 passed | 9 failed (1,085 tests)** in **`95.41s`** (`tests 55%`, `import 32%`, `environment 7%`, `setup 4%`, `transform 2%`) — 9 tests in `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx` timed out at `5000ms` (even isolated, that file took `22.89s` under `happy-dom` vs `9.63s` under `--maxWorkers=2` on `jsdom`).
    - **Decision:** Keep `environment: 'jsdom'` on the `dom` project and remove `happy-dom` (`pnpm remove happy-dom`).

---

## Rollback

- Phase 3: `git checkout -- .github/workflows/ci.yml`
- Phase 2: `git checkout -- vite.config.ts src/test/setup.ts src/shared/theme/themeStore.test.ts`
- Phase 1: `git checkout -- src/features/cleaning-jobs/pages/ src/features/invoices/components/InvoiceForm.test.tsx src/features/companies/pages/`

## Conventional commits

Branch name: `chore/T3C-NNN-speed-up-vitest` (or `test/T3C-NNN-speed-up-vitest`)  
PR title: `test(web): speed up vitest unit and component tests`

1. **Phase 1:**
   - Subject: `test(web): speed up slow form and list component tests`
   - Files staged: `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx src/features/cleaning-jobs/pages/CleaningJobList.test.tsx src/features/invoices/components/InvoiceForm.test.tsx src/features/companies/pages/CompanyForms.test.tsx src/features/companies/pages/CompanyEdit.test.tsx`
   - Footer: `Refs: T3C-NNN`
2. **Phase 2:**
   - Subject: `build(web): split vitest unit and dom projects`
   - Files staged: `vite.config.ts src/test/setup.ts src/shared/theme/themeStore.test.ts`
   - Footer: `Refs: T3C-NNN`
3. **Phase 3:**
   - Subject: `chore(ci): remove vitest maxWorkers=2 cap in lint-and-unit`
   - Files staged: `.github/workflows/ci.yml`
   - Footer: `Refs: T3C-NNN`
