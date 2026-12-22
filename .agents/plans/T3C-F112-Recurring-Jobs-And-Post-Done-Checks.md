# T3C-F112 Tag recurring jobs, duplicate next occurrence, and post-Done checks

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B111** (`recurring_types`, `recurring_cleaning_jobs`, `create_cleaning_job`, `update_cleaning_job`, `schedule_next_cleaning_job`).
- Dispatchers need to tag a cleaning job with a recurring type (and optional `effective_period`) when creating or editing it, duplicate a recurring job to its suggested next date from View (`CleaningJobShow`) and Edit (`CleaningJobEdit`) via a reusable component, and get an automatic post-Done modal prompt if a finished recurring job does not yet have its follow-up clean scheduled.

## Facts (verified 2026-12-22)

1. Prerequisite `T3C-B111` adds `recurring_types` (with `code`, `name`, `color_motif`), `recurring_cleaning_jobs` (`cleaning_job_id`, `recurring_type_id`, `effective_period`, `next_cleaning_job_id`), `schedule_next_cleaning_job(p_source_job_id, p_schedule)`, and recurring fields on `create_cleaning_job` / `update_cleaning_job`, reflected in `src/types/database.types.ts`.
2. `src/features/cleaners/utils/cleanerHours.ts` implements `todayInTimeZone`, `parseDateRange`, `isDateInRange`, and `formatEffectivePeriod`.
3. `eslint.config.js` enforces `app -> features -> shared -> types`, forbids `../` imports (`@/` only), forbids `src/features/*` from importing other features, and enables `react-refresh/only-export-components`.
4. `src/shared/invoice-check/` (`useInvoiceCreationCheck.ts`, `ExistingInvoicesModal.tsx`) is the existing pattern for reusable check hooks + modals.
5. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, `CleaningJobEdit.tsx`, `CleaningJobShow.tsx`, and `CleaningJobList.tsx` are tested in Vitest without `.env.local` (mocking `@/shared/supabase`, `@refinedev/core`, `@refinedev/antd`, `react-router`, and `antd` in part). Existing payload tests in `createJobPayload.test.ts`, `editJobPayload.test.ts`, `CleaningJobCreate.save.test.tsx`, and `CleaningJobEdit.test.tsx` assert exact payload equality (`toEqual(...)`).
6. Status transitions to `Done` (`10000000-0000-0000-0000-000000000004`) occur in `CleaningJobStatusSelect.tsx` (in `CleaningJobList.tsx`) and `CleaningJobEdit.tsx`.

## Decisions already made (do not reopen)

- **Reusable component lives in `src/shared/recurring-job/`** (`ScheduleNextCleaningJob`, `ScheduleNextJobModal`, `usePostDoneChecks`, plus pure date helpers and API callers) so any feature can reuse it without violating ESLint's feature-boundary rule.
- **PostgreSQL `daterange` helpers** move to `src/shared/date-range/dateRange.ts` and are re-exported from `src/features/cleaners/utils/cleanerHours.ts` so cleaners and recurring jobs share one parser.
- **Suggested next date** (in preferred `timeZone`): `weekly` → `+7 days`; `bi_weekly` → `+14 days`; `monthly` → `+1 month` (calendar date); `recurring` → blank (dispatcher picks date/time).
- **`effective_period` in post-Done checks:** optional. If set and the suggested next date falls outside `effective_period` (or for `recurring`, today in `timeZone` is past the `effective_period` end date), the post-Done modal is skipped automatically.
- **Cleaners left unassigned by default:** `ScheduleNextCleaningJob` leaves cleaners unassigned and renders a `<Link to="/cleaning-jobs/edit/<nextId>">` hyperlink (both after scheduling and when `next_cleaning_job_id` already exists) so the dispatcher can jump to Edit if they want to assign cleaners or tweak details.
- **Payload backwards-compatibility:** `buildCreateJobPayload` and `buildUpdateJobPayload` omit `recurring_type_id`, `effective_from`, and `effective_to` when `recurring_type_id` is unset (`undefined`), preserving existing payload test assertions.
- **PostgREST ambiguous-FK hint:** Because `recurring_cleaning_jobs` has two foreign keys to `cleaning_jobs` (`cleaning_job_id` and `next_cleaning_job_id`), PostgREST embeds MUST use `!recurring_cleaning_jobs_cleaning_job_id_fkey`.

### Open questions (do not block)

- Monthly cadence uses same calendar date (`+ 1 month`). Changing to Nth-weekday-of-month later only requires changing `suggestNextSchedule` in `src/shared/recurring-job/suggestNextSchedule.ts`.

## Out of scope

- Adding the `Recurring` column and filter to `CleaningJobList` / `CleaningJobFilterBar` (handled in `T3C-F113`).
- Embedding `ScheduleNextCleaningJob` in another feature (built in `src/shared/recurring-job/` ready for reuse).

---

## Steps

### Phase 1: Shared date-range helpers & `src/shared/recurring-job/` module

0. **Baseline.** Verify `src/types/database.types.ts` contains `schedule_next_cleaning_job` and `recurring_cleaning_jobs` (from `T3C-B111`). If not, **stop and report**.

1. **Create `src/shared/date-range/dateRange.ts`.**

```ts
export interface ParsedDateRange {
  startInclusive: string | null
  endInclusive: string | null
}

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
  return dt.toISOString().slice(0, 10)
}

function formatIsoDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Today's YYYY-MM-DD wall-clock date in the given IANA time zone. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Parses a PostgreSQL daterange string (e.g. "[2026-01-01,)") into inclusive ISO bounds. */
export function parseDateRange(period: string): ParsedDateRange | null {
  if (!period || period === 'empty') return null
  const match = /^([[(])([^,]*),([^)\]]*)([)\]])$/.exec(period.trim())
  if (!match) return null
  const [, openBracket = '[', rawStart = '', rawEnd = '', closeBracket = ')'] = match
  const trimmedStart = rawStart.trim()
  const trimmedEnd = rawEnd.trim()
  const startInclusive = trimmedStart
    ? openBracket === '['
      ? trimmedStart
      : addDaysIso(trimmedStart, 1)
    : null
  const endInclusive = trimmedEnd
    ? closeBracket === ']'
      ? trimmedEnd
      : addDaysIso(trimmedEnd, -1)
    : null
  if (startInclusive !== null && endInclusive !== null && startInclusive > endInclusive) {
    return null
  }
  return { startInclusive, endInclusive }
}

/** True when `isoDate` (YYYY-MM-DD) falls inside the PostgreSQL daterange `period`. */
export function isDateInRange(isoDate: string, period: string): boolean {
  const parsed = parseDateRange(period)
  if (!parsed) return false
  if (parsed.startInclusive !== null && isoDate < parsed.startInclusive) return false
  if (parsed.endInclusive !== null && isoDate > parsed.endInclusive) return false
  return true
}

/** Human-readable label for a PostgreSQL daterange effective period. */
export function formatEffectivePeriod(period: string): string {
  const parsed = parseDateRange(period)
  if (!parsed) return 'Invalid period'
  const { startInclusive, endInclusive } = parsed
  if (startInclusive !== null && endInclusive !== null) {
    if (startInclusive === endInclusive) return formatIsoDate(startInclusive)
    return `${formatIsoDate(startInclusive)} – ${formatIsoDate(endInclusive)}`
  }
  if (startInclusive !== null) return `From ${formatIsoDate(startInclusive)} (ongoing)`
  if (endInclusive !== null) return `Until ${formatIsoDate(endInclusive)}`
  return 'Always'
}
```

2. **Re-export from `src/features/cleaners/utils/cleanerHours.ts`.**
   - Find (anchor line `import type { Dayjs } from 'dayjs'`):
```ts
import type { Dayjs } from 'dayjs'
import type { CleanerHoursSummary } from '@/types/db'

export interface ParsedDateRange {
  startInclusive: string | null
  endInclusive: string | null
}

export interface CapacityHoursFormValues {
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface CapacityHoursPayload {
  hours: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
}

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
  return dt.toISOString().slice(0, 10)
}

function formatIsoDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Today's YYYY-MM-DD wall-clock date in the given IANA time zone. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Parses a PostgreSQL daterange string (e.g. "[2026-01-01,)") into inclusive ISO bounds. */
export function parseDateRange(period: string): ParsedDateRange | null {
  if (!period || period === 'empty') return null
  const match = /^([[(])([^,]*),([^)\]]*)([)\]])$/.exec(period.trim())
  if (!match) return null
  const [, openBracket = '[', rawStart = '', rawEnd = '', closeBracket = ')'] = match
  const trimmedStart = rawStart.trim()
  const trimmedEnd = rawEnd.trim()
  const startInclusive = trimmedStart
    ? openBracket === '['
      ? trimmedStart
      : addDaysIso(trimmedStart, 1)
    : null
  const endInclusive = trimmedEnd
    ? closeBracket === ']'
      ? trimmedEnd
      : addDaysIso(trimmedEnd, -1)
    : null
  if (startInclusive !== null && endInclusive !== null && startInclusive > endInclusive) {
    return null
  }
  return { startInclusive, endInclusive }
}

/** True when `isoDate` (YYYY-MM-DD) falls inside the PostgreSQL daterange `period`. */
export function isDateInRange(isoDate: string, period: string): boolean {
  const parsed = parseDateRange(period)
  if (!parsed) return false
  if (parsed.startInclusive !== null && isoDate < parsed.startInclusive) return false
  if (parsed.endInclusive !== null && isoDate > parsed.endInclusive) return false
  return true
}
```
   - Replace with:
```ts
import type { Dayjs } from 'dayjs'
import {
  formatEffectivePeriod,
  isDateInRange,
  parseDateRange,
  todayInTimeZone,
  type ParsedDateRange,
} from '@/shared/date-range/dateRange'
import type { CleanerHoursSummary } from '@/types/db'

export { formatEffectivePeriod, isDateInRange, parseDateRange, todayInTimeZone }
export type { ParsedDateRange }

export interface CapacityHoursFormValues {
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface CapacityHoursPayload {
  hours: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
}
```
   - Find (anchor line `/** Human-readable label for a PostgreSQL daterange effective period. */`):
```ts
/** Human-readable label for a PostgreSQL daterange effective period. */
export function formatEffectivePeriod(period: string): string {
  const parsed = parseDateRange(period)
  if (!parsed) return 'Invalid period'
  const { startInclusive, endInclusive } = parsed
  if (startInclusive !== null && endInclusive !== null) {
    if (startInclusive === endInclusive) return formatIsoDate(startInclusive)
    return `${formatIsoDate(startInclusive)} – ${formatIsoDate(endInclusive)}`
  }
  if (startInclusive !== null) return `From ${formatIsoDate(startInclusive)} (ongoing)`
  if (endInclusive !== null) return `Until ${formatIsoDate(endInclusive)}`
  return 'Always'
}

```
   - Replace with `""` (delete duplicate definition).

3. **Add `RecurringType` and `RecurringCleaningJob` to `src/types/db.ts`.**
   - Find (anchor line `export type CleaningStatus = Tables<'cleaning_statuses'>`):
```ts
export type CleaningStatus = Tables<'cleaning_statuses'>
```
   - Replace with:
```ts
export type CleaningStatus = Tables<'cleaning_statuses'>
export type RecurringType = Tables<'recurring_types'>
// The generated type says daterange is unknown; the REST API returns its text form (e.g. "[2026-01-01,)").
export type RecurringCleaningJob = Omit<Tables<'recurring_cleaning_jobs'>, 'effective_period'> & {
  effective_period: string | null
}
```

4. **Create `src/shared/recurring-job/recurringTypes.ts`.**

```ts
/** Fixed UUID of the Done cleaning status (supabase/seeds/04_cleaning_statuses.sql). */
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'

export interface RecurringTypeInfo {
  id: string
  code: string
  name: string
  color_motif: string
}

export interface RecurringJobCheckRecord {
  id: string
  cleaning_job_id: string
  recurring_type_id: string
  effective_period: string | null
  next_cleaning_job_id: string | null
  recurring_types: RecurringTypeInfo
  cleaning_jobs: {
    id: string
    schedule: string
    clients: { name: string } | null
  }
}
```

5. **Create `src/shared/recurring-job/suggestNextSchedule.ts` and `.test.ts`.**

`src/shared/recurring-job/suggestNextSchedule.ts`:
```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { isDateInRange, parseDateRange, todayInTimeZone } from '@/shared/date-range/dateRange'

dayjs.extend(utc)
dayjs.extend(timezone)

/** Converts a wall-clock Dayjs picker value in `timeZone` to a UTC ISO string. */
export function wallClockToIso(schedule: Dayjs, timeZone: string): string {
  return dayjs.tz(schedule.format('YYYY-MM-DD HH:mm:ss'), timeZone).toISOString()
}

/**
 * Suggests the next wall-clock Dayjs schedule in `timeZone` for a recurring cleaning job.
 * Returns undefined for `recurring` (no definite date) or unknown codes.
 */
export function suggestNextSchedule(
  sourceScheduleIso: string,
  recurringCode: string,
  timeZone: string,
): Dayjs | undefined {
  const localWallClock = dayjs(dayjs(sourceScheduleIso).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss'))
  if (!localWallClock.isValid()) return undefined

  switch (recurringCode) {
    case 'weekly':
      return localWallClock.add(7, 'day')
    case 'bi_weekly':
      return localWallClock.add(14, 'day')
    case 'monthly':
      return localWallClock.add(1, 'month')
    case 'recurring':
    default:
      return undefined
  }
}

/** True when `schedule` (wall-clock YYYY-MM-DD) falls inside `effectivePeriod`, or when unset. */
export function isScheduleWithinEffectivePeriod(
  schedule: Dayjs,
  effectivePeriod: string | null | undefined,
): boolean {
  if (!effectivePeriod) return true
  return isDateInRange(schedule.format('YYYY-MM-DD'), effectivePeriod)
}

/**
 * True when the post-Done prompt should open: no next job is scheduled yet, and the next
 * occurrence (or today for `recurring`) is within `effectivePeriod`.
 */
export function shouldPromptAfterDone(
  sourceScheduleIso: string,
  recurringCode: string,
  effectivePeriod: string | null | undefined,
  nextCleaningJobId: string | null,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  if (nextCleaningJobId !== null) return false
  if (!effectivePeriod) return true

  const suggested = suggestNextSchedule(sourceScheduleIso, recurringCode, timeZone)
  if (suggested !== undefined) {
    return isScheduleWithinEffectivePeriod(suggested, effectivePeriod)
  }

  const parsed = parseDateRange(effectivePeriod)
  if (!parsed) return false
  if (parsed.endInclusive === null) return true
  return todayInTimeZone(timeZone, now) <= parsed.endInclusive
}
```

`src/shared/recurring-job/suggestNextSchedule.test.ts`:
```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  isScheduleWithinEffectivePeriod,
  shouldPromptAfterDone,
  suggestNextSchedule,
  wallClockToIso,
} from '@/shared/recurring-job/suggestNextSchedule'

describe('suggestNextSchedule', () => {
  it('adds 7 days for weekly, 14 days for bi_weekly, and 1 month for monthly in wall-clock time', () => {
    const source = '2026-01-15T16:00:00.000Z'
    expect(suggestNextSchedule(source, 'weekly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-01-22 09:00',
    )
    expect(
      suggestNextSchedule(source, 'bi_weekly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-01-29 09:00')
    expect(suggestNextSchedule(source, 'monthly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-02-15 09:00',
    )
  })

  it('keeps wall-clock time across DST spring-forward', () => {
    const beforeDst = '2026-03-01T16:00:00.000Z'
    const suggested = suggestNextSchedule(beforeDst, 'bi_weekly', 'America/Denver')
    expect(suggested?.format('YYYY-MM-DD HH:mm')).toBe('2026-03-15 09:00')
    expect(suggested ? wallClockToIso(suggested, 'America/Denver') : null).toBe(
      '2026-03-15T15:00:00.000Z',
    )
  })

  it('returns undefined for recurring (no definite date)', () => {
    expect(suggestNextSchedule('2026-01-15T16:00:00.000Z', 'recurring', 'UTC')).toBeUndefined()
  })
})

describe('isScheduleWithinEffectivePeriod', () => {
  it('checks inclusive bounds and allows null', () => {
    const date = dayjs('2026-02-01T09:00:00')
    expect(isScheduleWithinEffectivePeriod(date, null)).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-15)')).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-01)')).toBe(false)
  })
})

describe('shouldPromptAfterDone', () => {
  it('returns false when next_cleaning_job_id already exists or suggested date passes effective_period', () => {
    expect(
      shouldPromptAfterDone('2026-01-10T09:00:00Z', 'weekly', null, 'job-2', 'UTC'),
    ).toBe(false)
    expect(
      shouldPromptAfterDone(
        '2026-01-28T09:00:00Z',
        'weekly',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
      ),
    ).toBe(false)
  })

  it('prompts for recurring only while today is on or before effective_period end', () => {
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
        new Date('2026-01-31T12:00:00Z'),
      ),
    ).toBe(true)
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
        new Date('2026-02-01T12:00:00Z'),
      ),
    ).toBe(false)
  })
})
```

6. **Create `src/shared/recurring-job/fetchRecurringJobForScheduleCheck.ts` and `.test.ts`.**

`src/shared/recurring-job/fetchRecurringJobForScheduleCheck.ts`:
```ts
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import type { AppSupabaseClient } from '@/shared/supabase'

const SELECT = [
  'id',
  'cleaning_job_id',
  'recurring_type_id',
  'effective_period',
  'next_cleaning_job_id',
  'recurring_types(id, code, name, color_motif)',
  'cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, schedule, clients(name))',
].join(', ')

/**
 * Fetches recurring metadata and source job summary for one cleaning job, or null if not recurring.
 */
export async function fetchRecurringJobForScheduleCheck(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<RecurringJobCheckRecord | null> {
  const { data, error } = await client
    .from('recurring_cleaning_jobs')
    .select(SELECT)
    .eq('cleaning_job_id', cleaningJobId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data as unknown as RecurringJobCheckRecord | null
}
```

`src/shared/recurring-job/fetchRecurringJobForScheduleCheck.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchRecurringJobForScheduleCheck } from '@/shared/recurring-job/fetchRecurringJobForScheduleCheck'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchRecurringJobForScheduleCheck', () => {
  it('queries recurring_cleaning_jobs by cleaning_job_id and returns the record', async () => {
    const row = {
      id: 'r1',
      cleaning_job_id: 'j1',
      recurring_type_id: 'rt2',
      effective_period: null,
      next_cleaning_job_id: null,
      recurring_types: { id: 'rt2', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
      cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    }
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ select })
    const client = { from } as unknown as AppSupabaseClient

    const result = await fetchRecurringJobForScheduleCheck(client, 'j1')

    expect(from).toHaveBeenCalledWith('recurring_cleaning_jobs')
    expect(eq).toHaveBeenCalledWith('cleaning_job_id', 'j1')
    expect(result).toEqual(row)
  })

  it('throws when the query fails', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: { message: 'db down' } })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ select })
    const client = { from } as unknown as AppSupabaseClient

    await expect(fetchRecurringJobForScheduleCheck(client, 'j1')).rejects.toThrow('db down')
  })
})
```

7. **Create `src/shared/recurring-job/scheduleNextCleaningJob.ts` and `.test.ts`.**

`src/shared/recurring-job/scheduleNextCleaningJob.ts`:
```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface ScheduleNextCleaningJobInput {
  sourceJobId: string
  schedule: string
}

/**
 * Calls schedule_next_cleaning_job: duplicates the recurring cleaning job to `schedule` with
 * cleaners left unassigned and returns the newly created cleaning job id.
 */
export async function scheduleNextCleaningJob(
  client: AppSupabaseClient,
  { sourceJobId, schedule }: ScheduleNextCleaningJobInput,
): Promise<string> {
  const { data, error } = await client.rpc('schedule_next_cleaning_job', {
    p_source_job_id: sourceJobId,
    p_schedule: schedule,
  })
  if (error) throw new Error(error.message)
  return data
}
```

`src/shared/recurring-job/scheduleNextCleaningJob.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextCleaningJob'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('scheduleNextCleaningJob', () => {
  it('calls schedule_next_cleaning_job and returns the new job id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'new-job-id', error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    const id = await scheduleNextCleaningJob(client, {
      sourceJobId: 'src-1',
      schedule: '2026-01-17T16:00:00.000Z',
    })

    expect(rpc).toHaveBeenCalledWith('schedule_next_cleaning_job', {
      p_source_job_id: 'src-1',
      p_schedule: '2026-01-17T16:00:00.000Z',
    })
    expect(id).toBe('new-job-id')
  })

  it('throws the database error message on failure', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'The next cleaning job has already been scheduled' },
    })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(
      scheduleNextCleaningJob(client, {
        sourceJobId: 'src-1',
        schedule: '2026-01-17T16:00:00.000Z',
      }),
    ).rejects.toThrow('The next cleaning job has already been scheduled')
  })
})
```

8. **Create `src/shared/recurring-job/ScheduleNextCleaningJob.tsx` and `.test.tsx`.**

`src/shared/recurring-job/ScheduleNextCleaningJob.tsx`:
```tsx
import { useEffect, useState, type ReactNode } from 'react'
import { CalendarOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Flex, Form, Space, Typography } from 'antd'
import type { Dayjs } from 'dayjs'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import type { RecurringTypeInfo } from '@/shared/recurring-job/recurringTypes'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextCleaningJob'
import {
  isScheduleWithinEffectivePeriod,
  suggestNextSchedule,
  wallClockToIso,
} from '@/shared/recurring-job/suggestNextSchedule'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface ScheduleNextCleaningJobProps {
  sourceJobId: string
  sourceSchedule: string
  clientName?: string
  recurringType: RecurringTypeInfo
  effectivePeriod: string | null
  nextCleaningJobId: string | null
  timeZone: string
  canSchedule: boolean
  onScheduled?: (newJobId: string) => void
  onEditNavigate?: () => void
  secondaryAction?: ReactNode
}

interface FormValues {
  schedule?: Dayjs
}

/**
 * Reusable component for duplicating a recurring cleaning job to its next occurrence.
 * Pre-fills the suggested date/time (except for `recurring`), leaves cleaners unassigned by default,
 * and links to the Edit page of the scheduled cleaning job.
 */
export function ScheduleNextCleaningJob({
  sourceJobId,
  sourceSchedule,
  clientName,
  recurringType,
  effectivePeriod,
  nextCleaningJobId,
  timeZone,
  canSchedule,
  onScheduled,
  onEditNavigate,
  secondaryAction,
}: ScheduleNextCleaningJobProps) {
  const [form] = Form.useForm<FormValues>()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [createdJobId, setCreatedJobId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const scheduledId = nextCleaningJobId ?? createdJobId
  const suggested = suggestNextSchedule(sourceSchedule, recurringType.code, timeZone)
  const pickedSchedule = Form.useWatch('schedule', form)

  useEffect(() => {
    form.setFieldsValue({ schedule: suggested })
  }, [form, sourceJobId, recurringType.code, sourceSchedule, timeZone, suggested])

  const outsideEffectivePeriod =
    pickedSchedule !== undefined && !isScheduleWithinEffectivePeriod(pickedSchedule, effectivePeriod)

  const handleFinish = async (values: FormValues) => {
    if (!values.schedule || submitting) return
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const newJobId = await scheduleNextCleaningJob(supabase, {
        sourceJobId,
        schedule: wallClockToIso(values.schedule, timeZone),
      })
      await queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      setCreatedJobId(newJobId)
      onScheduled?.(newJobId)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to schedule next clean')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Flex vertical gap={12}>
      <Flex align="center" gap={8} wrap>
        <ColorMotifTag motif={recurringType.color_motif}>{recurringType.name}</ColorMotifTag>
        {effectivePeriod ? (
          <Typography.Text type="secondary">
            Effective: {formatEffectivePeriod(effectivePeriod)}
          </Typography.Text>
        ) : null}
      </Flex>

      <Typography.Text type="secondary">
        {clientName ? `${clientName} · ` : ''}
        Current clean: {formatSchedule(sourceSchedule, timeZone)}
      </Typography.Text>

      {scheduledId !== null ? (
        <Alert
          type="success"
          showIcon
          icon={<CheckCircleOutlined />}
          message={
            createdJobId !== null
              ? 'Next cleaning job scheduled.'
              : 'The next cleaning job is already scheduled.'
          }
          description={
            <Flex vertical gap={6}>
              <span>Cleaners are left unassigned by default.</span>
              <Link to={`/cleaning-jobs/edit/${scheduledId}`} onClick={onEditNavigate}>
                <Space size={4}>
                  <EditOutlined />
                  <span>Edit next cleaning job</span>
                </Space>
              </Link>
            </Flex>
          }
        />
      ) : !canSchedule ? (
        <Typography.Text type="secondary">No next cleaning job scheduled yet.</Typography.Text>
      ) : (
        <Form<FormValues>
          form={form}
          layout="vertical"
          initialValues={{ schedule: suggested }}
          onFinish={(values) => {
            void handleFinish(values)
          }}
        >
          <Form.Item
            label="Next date and time"
            name="schedule"
            extra={`Times are in ${timeZone}. Cleaners will be left unassigned; use Edit on the new job to assign cleaners or update details.`}
            rules={[{ required: true, message: 'Choose the next date and time' }]}
          >
            <DatePicker
              showTime={{ minuteStep: 15 }}
              format="ddd D MMM YYYY, h:mm A"
              style={{ width: '100%' }}
            />
          </Form.Item>

          {outsideEffectivePeriod && effectivePeriod ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={`This date is outside the effective period (${formatEffectivePeriod(effectivePeriod)}).`}
            />
          ) : null}

          {errorMessage ? (
            <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errorMessage} />
          ) : null}

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              icon={<CalendarOutlined />}
              loading={submitting}
            >
              Schedule next clean
            </Button>
            {secondaryAction}
          </Space>
        </Form>
      )}
    </Flex>
  )
}
```

`src/shared/recurring-job/ScheduleNextCleaningJob.test.tsx`:
```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextCleaningJob'

const invalidate = vi.fn()
const invalidateQueries = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/scheduleNextCleaningJob', () => ({
  scheduleNextCleaningJob: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: Dayjs
      onChange?: (next: Dayjs | null) => void
    }) => (
      <input
        id={id}
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
  }
})

describe('ScheduleNextCleaningJob', () => {
  beforeEach(() => {
    vi.mocked(scheduleNextCleaningJob).mockReset()
    invalidate.mockReset()
    invalidate.mockResolvedValue(undefined)
    invalidateQueries.mockReset()
    invalidateQueries.mockResolvedValue(undefined)
  })

  it('pre-fills suggested next date for weekly, schedules, and renders edit link', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('new-job-99')
    const onScheduled = vi.fn()

    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          clientName="Ada Lovelace"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
          onScheduled={onScheduled}
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('2026-01-17 09:00')
    await userEvent.click(screen.getByRole('button', { name: 'Schedule next clean' }))

    await waitFor(() => {
      expect(scheduleNextCleaningJob).toHaveBeenCalledWith(
        {},
        { sourceJobId: 'job-1', schedule: '2026-01-17T09:00:00.000Z' },
      )
    })
    expect(onScheduled).toHaveBeenCalledWith('new-job-99')
    expect(await screen.findByRole('link', { name: /Edit next cleaning job/i })).toHaveAttribute(
      'href',
      '/cleaning-jobs/edit/new-job-99',
    )
  })

  it('leaves date empty for recurring and requires choosing one', async () => {
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-r', code: 'recurring', name: 'Recurring', color_motif: 'gold' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Schedule next clean' }))
    expect(await screen.findByText('Choose the next date and time')).toBeInTheDocument()
    expect(scheduleNextCleaningJob).not.toHaveBeenCalled()
  })

  it('shows link to existing next job when already scheduled', () => {
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId="job-2"
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('The next cleaning job is already scheduled.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit next cleaning job/i })).toHaveAttribute(
      'href',
      '/cleaning-jobs/edit/job-2',
    )
  })
})
```

9. **Create `src/shared/recurring-job/ScheduleNextJobModal.tsx`, `src/shared/recurring-job/usePostDoneChecks.ts`, and `src/shared/recurring-job/usePostDoneChecks.test.tsx`.**

`src/shared/recurring-job/ScheduleNextJobModal.tsx`:
```tsx
import { Button, Modal } from 'antd'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'

export interface ScheduleNextJobModalProps {
  record: RecurringJobCheckRecord | null
  timeZone: string
  canSchedule: boolean
  onClose: () => void
  onEditNavigate?: () => void
}

/**
 * Modal presented by post-Done checks when a completed recurring job does not yet have a follow-up
 * cleaning job scheduled. Wraps `ScheduleNextCleaningJob`.
 */
export function ScheduleNextJobModal({
  record,
  timeZone,
  canSchedule,
  onClose,
  onEditNavigate,
}: ScheduleNextJobModalProps) {
  return (
    <Modal
      open={record !== null}
      title="Schedule next recurring clean"
      footer={null}
      destroyOnHidden
      onCancel={onClose}
    >
      {record ? (
        <ScheduleNextCleaningJob
          key={record.cleaning_job_id}
          sourceJobId={record.cleaning_job_id}
          sourceSchedule={record.cleaning_jobs.schedule}
          clientName={record.cleaning_jobs.clients?.name}
          recurringType={record.recurring_types}
          effectivePeriod={record.effective_period}
          nextCleaningJobId={record.next_cleaning_job_id}
          timeZone={timeZone}
          canSchedule={canSchedule}
          onEditNavigate={onEditNavigate ?? onClose}
          secondaryAction={<Button onClick={onClose}>Close</Button>}
        />
      ) : null}
    </Modal>
  )
}
```

`src/shared/recurring-job/usePostDoneChecks.ts`:
```ts
import { useCan } from '@refinedev/core'
import { App } from 'antd'
import { useCallback, useRef, useState } from 'react'
import { fetchRecurringJobForScheduleCheck } from '@/shared/recurring-job/fetchRecurringJobForScheduleCheck'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import type { ScheduleNextJobModalProps } from '@/shared/recurring-job/ScheduleNextJobModal'
import { shouldPromptAfterDone } from '@/shared/recurring-job/suggestNextSchedule'
import { supabase } from '@/shared/supabase'

export interface PostDoneCheckOptions {
  /** Called when all post-Done checks finish (immediately if no prompt, or on modal close). */
  onComplete?: () => void
  /** Called when the user navigates directly from a modal link (skips `onComplete`). */
  onNavigate?: () => void
}

/**
 * Reusable post-Done check pipeline for cleaning jobs.
 * Check #1: if the completed job is recurring, has no next job scheduled, and its next occurrence
 * falls within `effective_period`, opens `ScheduleNextJobModal`.
 */
export function usePostDoneChecks(timeZone: string) {
  const { message } = App.useApp()
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const [pendingRecord, setPendingRecord] = useState<RecurringJobCheckRecord | null>(null)
  const callbacksRef = useRef<PostDoneCheckOptions>({})
  const inFlightRef = useRef(false)

  const closeAndFinish = useCallback(() => {
    setPendingRecord(null)
    const onComplete = callbacksRef.current.onComplete
    callbacksRef.current = {}
    onComplete?.()
  }, [])

  const closeForNavigate = useCallback(() => {
    setPendingRecord(null)
    const onNavigate = callbacksRef.current.onNavigate
    callbacksRef.current = {}
    onNavigate?.()
  }, [])

  const runPostDoneChecks = useCallback(
    async (cleaningJobId: string, options: PostDoneCheckOptions = {}) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const record = await fetchRecurringJobForScheduleCheck(supabase, cleaningJobId)
        if (
          record !== null &&
          shouldPromptAfterDone(
            record.cleaning_jobs.schedule,
            record.recurring_types.code,
            record.effective_period,
            record.next_cleaning_job_id,
            timeZone,
          )
        ) {
          callbacksRef.current = options
          setPendingRecord(record)
          return
        }
        options.onComplete?.()
      } catch (err) {
        void message.error(
          err instanceof Error ? err.message : 'Could not run post-completion checks.',
        )
        options.onComplete?.()
      } finally {
        inFlightRef.current = false
      }
    },
    [message, timeZone],
  )

  const modalProps: ScheduleNextJobModalProps = {
    record: pendingRecord,
    timeZone,
    canSchedule: canCreateJob?.can === true,
    onClose: closeAndFinish,
    onEditNavigate: closeForNavigate,
  }

  return { runPostDoneChecks, modalProps }
}
```

`src/shared/recurring-job/usePostDoneChecks.test.tsx`:
```tsx
import { act, renderHook } from '@testing-library/react'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchRecurringJobForScheduleCheck } from '@/shared/recurring-job/fetchRecurringJobForScheduleCheck'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'

const canCreate = vi.hoisted(() => ({ value: true }))
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/fetchRecurringJobForScheduleCheck', () => ({
  fetchRecurringJobForScheduleCheck: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canCreate.value } }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { error: messageError } }),
    },
  }
})

const wrapper = ({ children }: { children: ReactNode }) => <App>{children}</App>

function recurringRecord(overrides: Partial<RecurringJobCheckRecord> = {}): RecurringJobCheckRecord {
  return {
    id: 'r1',
    cleaning_job_id: 'j1',
    recurring_type_id: 'rt-w',
    effective_period: null,
    next_cleaning_job_id: null,
    recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
    cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    ...overrides,
  }
}

describe('usePostDoneChecks', () => {
  beforeEach(() => {
    vi.mocked(fetchRecurringJobForScheduleCheck).mockReset()
    messageError.mockReset()
    canCreate.value = true
  })

  it('calls onComplete immediately when not recurring or already scheduled', async () => {
    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(null)
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })
    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)

    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(
      recurringRecord({ next_cleaning_job_id: 'j2' }),
    )
    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })
    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(2)
  })

  it('opens modal when recurring job has no next job and delays onComplete until close', async () => {
    const rec = recurringRecord()
    vi.mocked(fetchRecurringJobForScheduleCheck).mockResolvedValueOnce(rec)
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks('j1', { onComplete })
    })

    expect(result.current.modalProps.record).toEqual(rec)
    expect(onComplete).not.toHaveBeenCalled()

    act(() => {
      result.current.modalProps.onClose()
    })

    expect(result.current.modalProps.record).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
```

**Gate (Phase 1):** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/date-range/ src/shared/recurring-job/ src/features/cleaners/utils/cleanerHours.test.ts`
**Expect:** Zero lint errors, zero type errors, and all tests pass.

---

### Phase 2: Tagging in Create/Edit, Show/Edit duplication UI, and post-Done checks

10. **Update form & payload helpers (`createJobForm.ts`, `createJobPayload.ts`, `editJobForm.ts`, `editJobPayload.ts`, `showJobQuery.ts`).**
    - `src/features/cleaning-jobs/utils/createJobForm.ts`:
      - Find (anchor line `  /** Optional. The ids of the cleaners assigned to the job. */`):
```ts
  /** Optional. The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
}
```
        Replace with:
```ts
  /** Optional. The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
  recurring_type_id?: string | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}
```
      - Find (anchor line `  return {}`):
```ts
  return {}
}
```
        Replace with:
```ts
  if ('recurring_type_id' in changed && !changed.recurring_type_id) {
    return { effective_from: undefined, effective_to: undefined }
  }
  return {}
}
```
    - `src/features/cleaning-jobs/utils/createJobPayload.ts`:
      - Find (anchor line `  cleaner_ids: string[]`):
```ts
  cleaner_ids: string[]
  client: { id: string } | { name: string }
```
        Replace with:
```ts
  cleaner_ids: string[]
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
  client: { id: string } | { name: string }
```
      - Find (anchor line `    cleaner_ids: values.cleaner_ids ?? [],`):
```ts
    cleaner_ids: values.cleaner_ids ?? [],
  }
```
        Replace with:
```ts
    cleaner_ids: values.cleaner_ids ?? [],
    ...(values.recurring_type_id
      ? {
          recurring_type_id: values.recurring_type_id,
          effective_from: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
          effective_to: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
        }
      : {}),
  }
```
    - `src/features/cleaning-jobs/utils/editJobForm.ts`:
      - Find (anchor line `import type { Cleaner, CleaningJob } from '@/types/db'`):
```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type { Cleaner, CleaningJob } from '@/types/db'

dayjs.extend(utc)
dayjs.extend(timezone)

/** What the Edit Cleaning Job form holds. */
export interface EditJobFormValues {
  schedule?: Dayjs
  cleaning_status_id?: string
  cleaning_type_ids?: string[]
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
  pets?: string
  /** The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
}

/** The select of the one request that loads a job with its client, cleaning types and cleaners. */
export const EDIT_JOB_SELECT =
  '*, clients(name, company_id, companies(name)), cleaning_job_cleaning_types(cleaning_type_id), cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))'

/** A cleaning job as loaded for the edit screen. */
export type EditJobRow = CleaningJob & {
  clients: { name: string; company_id: string; companies: { name: string } | null } | null
  cleaning_job_cleaning_types: { cleaning_type_id: string }[]
  cleaning_job_assignments: { cleaner_id: string; cleaners: Cleaner | null }[]
}

/**
 * The form values of a loaded job. The schedule is shown as a wall-clock time in the time zone the
 * user sees dates in (the reverse of `scheduleToIso`).
 */
export function jobToFormValues(job: EditJobRow, timeZone: string): EditJobFormValues {
  return {
    schedule: dayjs(dayjs(job.schedule).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss')),
    cleaning_status_id: job.cleaning_status_id,
    cleaning_type_ids: job.cleaning_job_cleaning_types.map((row) => row.cleaning_type_id),
    contact_id: job.contact_id ?? undefined,
    property_id: job.property_id,
    est_hours: job.est_hours,
    rate: job.rate,
    notes: job.description ?? undefined,
    pets: job.pets ?? undefined,
    cleaner_ids: job.cleaning_job_assignments.map((row) => row.cleaner_id),
  }
}
```
        Replace with:
```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { parseDateRange } from '@/shared/date-range/dateRange'
import type { Cleaner, CleaningJob } from '@/types/db'

dayjs.extend(utc)
dayjs.extend(timezone)

/** What the Edit Cleaning Job form holds. */
export interface EditJobFormValues {
  schedule?: Dayjs
  cleaning_status_id?: string
  cleaning_type_ids?: string[]
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
  pets?: string
  /** The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
  recurring_type_id?: string | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface EmbeddedRecurringJob {
  id: string
  recurring_type_id: string
  effective_period: string | null
  next_cleaning_job_id: string | null
  recurring_types: { id: string; code: string; name: string; color_motif: string } | null
}

/** The select of the one request that loads a job with its client, cleaning types, cleaners and recurring settings. */
export const EDIT_JOB_SELECT = [
  '*',
  'clients(name, company_id, companies(name))',
  'cleaning_job_cleaning_types(cleaning_type_id)',
  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
  'recurring_cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, recurring_type_id, effective_period, next_cleaning_job_id, recurring_types(id, code, name, color_motif))',
].join(', ')

/** A cleaning job as loaded for the edit screen. */
export type EditJobRow = CleaningJob & {
  clients: { name: string; company_id: string; companies: { name: string } | null } | null
  cleaning_job_cleaning_types: { cleaning_type_id: string }[]
  cleaning_job_assignments: { cleaner_id: string; cleaners: Cleaner | null }[]
  recurring_cleaning_jobs?: EmbeddedRecurringJob | EmbeddedRecurringJob[] | null
}

/** Normalizes PostgREST 1:1 embed (object, single-element array, or null/undefined). */
export function unwrapRecurringJob(
  embedded: EmbeddedRecurringJob | EmbeddedRecurringJob[] | null | undefined,
): EmbeddedRecurringJob | null {
  if (!embedded) return null
  return Array.isArray(embedded) ? (embedded[0] ?? null) : embedded
}

/**
 * The form values of a loaded job. The schedule is shown as a wall-clock time in the time zone the
 * user sees dates in (the reverse of `scheduleToIso`).
 */
export function jobToFormValues(job: EditJobRow, timeZone: string): EditJobFormValues {
  const recurring = unwrapRecurringJob(job.recurring_cleaning_jobs)
  const parsedRange = recurring?.effective_period ? parseDateRange(recurring.effective_period) : null
  return {
    schedule: dayjs(dayjs(job.schedule).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss')),
    cleaning_status_id: job.cleaning_status_id,
    cleaning_type_ids: job.cleaning_job_cleaning_types.map((row) => row.cleaning_type_id),
    contact_id: job.contact_id ?? undefined,
    property_id: job.property_id,
    est_hours: job.est_hours,
    rate: job.rate,
    notes: job.description ?? undefined,
    pets: job.pets ?? undefined,
    cleaner_ids: job.cleaning_job_assignments.map((row) => row.cleaner_id),
    recurring_type_id: recurring?.recurring_type_id ?? undefined,
    effective_from: parsedRange?.startInclusive ? dayjs(parsedRange.startInclusive) : undefined,
    effective_to: parsedRange?.endInclusive ? dayjs(parsedRange.endInclusive) : undefined,
  }
}
```
    - `src/features/cleaning-jobs/utils/editJobPayload.ts`:
      - Find (anchor line `  property_id: string`):
```ts
  contact_id: string
  property_id: string
}
```
        Replace with:
```ts
  contact_id: string
  property_id: string
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
}
```
      - Find (anchor line `    property_id: need(values.property_id, 'property'),`):
```ts
    contact_id: need(values.contact_id, 'contact'),
    property_id: need(values.property_id, 'property'),
  }
```
        Replace with:
```ts
    contact_id: need(values.contact_id, 'contact'),
    property_id: need(values.property_id, 'property'),
    ...(values.recurring_type_id
      ? {
          recurring_type_id: values.recurring_type_id,
          effective_from: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
          effective_to: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
        }
      : {}),
  }
```
    - `src/features/cleaning-jobs/utils/showJobQuery.ts`:
      - Find (anchor line `  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',`):
```ts
  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
].join(', ')
```
        Replace with:
```ts
  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
  'recurring_cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, recurring_type_id, effective_period, next_cleaning_job_id, recurring_types(id, code, name, color_motif))',
].join(', ')
```

11. **Create `src/features/cleaning-jobs/components/JobRecurringFields.tsx` and `.test.tsx`.**

`src/features/cleaning-jobs/components/JobRecurringFields.tsx`:
```tsx
import { useSelect } from '@refinedev/antd'
import { Col, DatePicker, Form, Row, Select } from 'antd'
import type { Dayjs } from 'dayjs'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'
import type { RecurringType } from '@/types/db'

/**
 * Recurring cadence selector and optional effective_period bounds (`effective_from`, `effective_to`)
 * for Create and Edit cleaning job forms.
 */
export function JobRecurringFields() {
  const form = Form.useFormInstance()
  const recurringTypeId = Form.useWatch('recurring_type_id', form) as string | undefined
  const { selectProps } = useSelect<RecurringType>({
    resource: 'recurring_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const hasRecurring = Boolean(recurringTypeId)

  return (
    <Row gutter={[24, 0]}>
      <Col {...FIELD_COL}>
        <Form.Item label="Recurring" name="recurring_type_id">
          <Select {...selectProps} allowClear placeholder="One-time (not recurring)" />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item label="Effective from" name="effective_from">
          <DatePicker
            disabled={!hasRecurring}
            format="YYYY-MM-DD"
            placeholder="Optional start date"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Effective until"
          name="effective_to"
          dependencies={['effective_from']}
          rules={[
            ({ getFieldValue }) => ({
              validator(_, value: Dayjs | null | undefined) {
                const from = getFieldValue('effective_from') as Dayjs | null | undefined
                if (from && value && value.isBefore(from, 'day')) {
                  return Promise.reject(new Error('End date cannot be before start date'))
                }
                return Promise.resolve()
              },
            }),
          ]}
        >
          <DatePicker
            disabled={!hasRecurring}
            format="YYYY-MM-DD"
            placeholder="Ongoing"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
    </Row>
  )
}
```

`src/features/cleaning-jobs/components/JobRecurringFields.test.tsx`:
```tsx
import { render, screen } from '@testing-library/react'
import { Form } from 'antd'
import { describe, expect, it, vi } from 'vitest'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'Recurring', value: 'rt1' },
        { label: 'Weekly', value: 'rt2' },
      ],
    },
  }),
}))

describe('JobRecurringFields', () => {
  it('disables effective date inputs until a recurring type is set', () => {
    render(
      <Form>
        <JobRecurringFields />
      </Form>,
    )

    expect(screen.getByLabelText('Effective from')).toBeDisabled()
    expect(screen.getByLabelText('Effective until')).toBeDisabled()
  })

  it('enables effective date inputs when a recurring type is selected', () => {
    render(
      <Form initialValues={{ recurring_type_id: 'rt2' }}>
        <JobRecurringFields />
      </Form>,
    )

    expect(screen.getByLabelText('Effective from')).toBeEnabled()
    expect(screen.getByLabelText('Effective until')).toBeEnabled()
  })
})
```

12. **Wire `JobRecurringFields` into `CleaningJobCreate.tsx`.**
    - Find (anchor line `import { JobPropertyFields } from '@/features/cleaning-jobs/components/JobPropertyFields'`):
```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobPropertyFields } from '@/features/cleaning-jobs/components/JobPropertyFields'
```
      Replace with:
```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobPropertyFields } from '@/features/cleaning-jobs/components/JobPropertyFields'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'
```
    - Find (anchor line `<Divider orientation="left" orientationMargin={0}>` after `<JobWhenFields>`):
```tsx
              middle={
                <Form.Item
                  label="Company"
                  name="company_id"
                  rules={[{ required: true, message: 'Choose a company' }]}
                >
                  <Select {...companySelectProps} placeholder="Company" />
                </Form.Item>
              }
            />

            <Divider orientation="left" orientationMargin={0}>
              Client
```
      Replace with:
```tsx
              middle={
                <Form.Item
                  label="Company"
                  name="company_id"
                  rules={[{ required: true, message: 'Choose a company' }]}
                >
                  <Select {...companySelectProps} placeholder="Company" />
                </Form.Item>
              }
            />
            <JobRecurringFields />

            <Divider orientation="left" orientationMargin={0}>
              Client
```

13. **Wire `JobRecurringFields`, `ScheduleNextCleaningJob`, and `usePostDoneChecks` into `CleaningJobEdit.tsx`.**
    - Find (anchor line `import { useInvalidate, useOne } from '@refinedev/core'`):
```tsx
import { useInvalidate, useOne } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { App, Col, Divider, Form, Input, Row, Select, Typography } from 'antd'
```
      Replace with:
```tsx
import { useCan, useInvalidate, useOne } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { App, Card, Col, Divider, Form, Input, Row, Select, Typography } from 'antd'
```
    - Find (anchor line `import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'`):
```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
```
      Replace with:
```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
```
    - Find (anchor line `  EDIT_JOB_SELECT,`):
```tsx
  EDIT_JOB_SELECT,
  jobToFormValues,
  type EditJobFormValues,
  type EditJobRow,
} from '@/features/cleaning-jobs/utils/editJobForm'
```
      Replace with:
```tsx
  EDIT_JOB_SELECT,
  jobToFormValues,
  unwrapRecurringJob,
  type EditJobFormValues,
  type EditJobRow,
} from '@/features/cleaning-jobs/utils/editJobForm'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'
```
    - Find (anchor line `  const { timeZone, isLoaded } = usePreferredTimeZone()`):
```tsx
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
```
      Replace with:
```tsx
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const postDoneChecks = usePostDoneChecks(timeZone)
```
    - Find (anchor line `      await updateCleaningJob(supabase, id, payload)`):
```tsx
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      void navigate('/cleaning-jobs')
```
      Replace with:
```tsx
      const markedDoneNow =
        job?.cleaning_status_id !== DONE_CLEANING_STATUS_ID &&
        payload.cleaning_status_id === DONE_CLEANING_STATUS_ID
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      if (markedDoneNow) {
        await postDoneChecks.runPostDoneChecks(id, {
          onComplete: () => {
            void navigate('/cleaning-jobs')
          },
        })
      } else {
        void navigate('/cleaning-jobs')
      }
```
    - Find (anchor line `        onFinish={(values) => void onFinish(values)}`):
```tsx
        onFinish={(values) => void onFinish(values)}
        style={{ maxWidth: 1600 }}
```
      Replace with:
```tsx
        onFinish={(values) => void onFinish(values)}
        onValuesChange={(changed: Partial<EditJobFormValues>) => {
          if ('recurring_type_id' in changed && !changed.recurring_type_id) {
            form.setFieldsValue({ effective_from: undefined, effective_to: undefined })
          }
        }}
        style={{ maxWidth: 1600 }}
```
    - Find (anchor line `                  <Select {...statusSelectProps} placeholder="Status" />`):
```tsx
                  <Select {...statusSelectProps} placeholder="Status" />
                </Form.Item>
              }
            />

            <Divider orientation="left" orientationMargin={0}>
              Client
```
      Replace with:
```tsx
                  <Select {...statusSelectProps} placeholder="Status" />
                </Form.Item>
              }
            />
            <JobRecurringFields />

            <Divider orientation="left" orientationMargin={0}>
              Client
```
    - Find (anchor line `      </Form>\n    </Edit>`):
```tsx
      </Form>
    </Edit>
  )
}
```
      Replace with:
```tsx
      </Form>
      {(() => {
        const savedRecurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
        if (!job || !savedRecurring?.recurring_types || !isLoaded) return null
        return (
          <Card title="Duplicate recurring clean" size="small" style={{ marginTop: 24, maxWidth: 640 }}>
            <ScheduleNextCleaningJob
              key={job.id}
              sourceJobId={job.id}
              sourceSchedule={job.schedule}
              clientName={job.clients?.name}
              recurringType={savedRecurring.recurring_types}
              effectivePeriod={savedRecurring.effective_period}
              nextCleaningJobId={savedRecurring.next_cleaning_job_id}
              timeZone={timeZone}
              canSchedule={canCreateJob?.can === true}
            />
          </Card>
        )
      })()}
      <ScheduleNextJobModal {...postDoneChecks.modalProps} />
    </Edit>
  )
}
```

14. **Wire recurring display & `ScheduleNextCleaningJob` into `CleaningJobShow.tsx`.**
    - Find (anchor line `import { Button, Descriptions, Flex, Space, Typography } from 'antd'`):
```tsx
import { Button, Descriptions, Flex, Space, Typography } from 'antd'
```
      Replace with:
```tsx
import { Button, Card, Descriptions, Flex, Space, Typography } from 'antd'
```
    - Find (anchor line `import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'`):
```tsx
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
```
      Replace with:
```tsx
import { unwrapRecurringJob, type EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
```
    - Find (anchor line `  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })`):
```tsx
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
```
      Replace with:
```tsx
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
```
    - Find (anchor line `        <Descriptions.Item label="Cleaning types">`):
```tsx
        <Descriptions.Item label="Cleaning types">
          <Space wrap>
            {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
              row.cleaning_types ? (
                <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                  {row.cleaning_types.name}
                </ColorMotifTag>
              ) : null,
            )}
          </Space>
        </Descriptions.Item>
      </Descriptions>
```
      Replace with:
```tsx
        <Descriptions.Item label="Cleaning types">
          <Space wrap>
            {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
              row.cleaning_types ? (
                <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                  {row.cleaning_types.name}
                </ColorMotifTag>
              ) : null,
            )}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="Recurring">
          {(() => {
            const recurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
            if (!recurring?.recurring_types) return 'One-time'
            return (
              <Space wrap>
                <ColorMotifTag motif={recurring.recurring_types.color_motif}>
                  {recurring.recurring_types.name}
                </ColorMotifTag>
                {recurring.effective_period ? (
                  <Typography.Text type="secondary">
                    {formatEffectivePeriod(recurring.effective_period)}
                  </Typography.Text>
                ) : null}
              </Space>
            )
          })()}
        </Descriptions.Item>
      </Descriptions>
```
    - Find (anchor line `      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />`):
```tsx
      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />
```
      Replace with:
```tsx
      {(() => {
        const recurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
        if (!job || !recurring?.recurring_types) return null
        return (
          <Card title="Duplicate recurring clean" size="small" style={{ marginTop: 24, maxWidth: 640 }}>
            <ScheduleNextCleaningJob
              key={job.id}
              sourceJobId={job.id}
              sourceSchedule={job.schedule}
              clientName={job.clients?.name}
              recurringType={recurring.recurring_types}
              effectivePeriod={recurring.effective_period}
              nextCleaningJobId={recurring.next_cleaning_job_id}
              timeZone={timeZone}
              canSchedule={canCreateJob?.can === true}
            />
          </Card>
        )
      })()}

      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />
```

15. **Wire `usePostDoneChecks` + `ScheduleNextJobModal` into `CleaningJobStatusSelect.tsx` and `CleaningJobList.tsx`.**
    - In `src/features/cleaning-jobs/components/CleaningJobStatusSelect.tsx`:
      - Find (anchor line `import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'`):
```tsx
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
```
        Replace with:
```tsx
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
```
      - Find (anchor line `  statuses: CleaningStatusChoice[]`):
```tsx
  statuses: CleaningStatusChoice[]
}
```
        Replace with:
```tsx
  statuses: CleaningStatusChoice[]
  onMarkedDone?: (jobId: string) => void
}
```
      - Find (anchor line `  statuses,\n}: Props)`):
```tsx
  statuses,
}: Props) {
```
        Replace with:
```tsx
  statuses,
  onMarkedDone,
}: Props) {
```
      - Find (anchor line `    mutate(`):
```tsx
    mutate(
      { jobId, expectedStatusId: statusId, newStatusId },
      {
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Status change failed')
        },
      },
    )
```
        Replace with:
```tsx
    mutate(
      { jobId, expectedStatusId: statusId, newStatusId },
      {
        onSuccess: () => {
          if (newStatusId === DONE_CLEANING_STATUS_ID) {
            onMarkedDone?.(jobId)
          }
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Status change failed')
        },
      },
    )
```
    - In `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
      - Find (anchor line `import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'`):
```tsx
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
```
        Replace with:
```tsx
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'
```
      - Find (anchor line `  const invoiceCheck = useInvoiceCreationCheck()`):
```tsx
  const invoiceCheck = useInvoiceCreationCheck()
```
        Replace with:
```tsx
  const invoiceCheck = useInvoiceCreationCheck()
  const postDoneChecks = usePostDoneChecks(timeZone)
```
      - Find (anchor line `                statusColor={record.status_color}`):
```tsx
                statusColor={record.status_color}
                statuses={statuses}
              />
```
        Replace with:
```tsx
                statusColor={record.status_color}
                statuses={statuses}
                onMarkedDone={(doneJobId) => {
                  void postDoneChecks.runPostDoneChecks(doneJobId)
                }}
              />
```
      - Find (anchor line `      <ExistingInvoicesModal {...invoiceCheck.modalProps} />`):
```tsx
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </List>
```
        Replace with:
```tsx
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
      <ScheduleNextJobModal {...postDoneChecks.modalProps} />
    </List>
```

16. **Update page tests for the new mocks & recurring-job coverage.**
    - `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`:
      - Update `@refinedev/core` mock to include `useCan: () => ({ data: { can: true } })`, mock `@/shared/recurring-job/usePostDoneChecks` (with a `runPostDoneChecks` spy), `@/shared/recurring-job/ScheduleNextCleaningJob`, and `@/shared/recurring-job/ScheduleNextJobModal`, add `recurring_types` to `OPTIONS`, and add tests verifying:
        - saving with status changing to `Done` (`s4`) calls `runPostDoneChecks('j1', { onComplete: expect.any(Function) })` instead of calling `navigate` directly;
        - selecting a recurring type passes `recurring_type_id` to `updateCleaningJob`.
    - `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:
      - Update `useCan` mock to allow distinguishing `cleaning_jobs` (`create`), add tests verifying `'One-time'` renders for non-recurring jobs and the `'Duplicate recurring clean'` card + `ScheduleNextCleaningJob` render when `recurring_cleaning_jobs` is present.
    - `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:
      - Mock `@/shared/recurring-job/usePostDoneChecks` and `@/shared/recurring-job/ScheduleNextJobModal`, and add a test verifying `runPostDoneChecks` is invoked when `CleaningJobStatusSelect`'s `onSuccess` fires for `Done` (`10000000-0000-0000-0000-000000000004`).
    - `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`:
      - Add `recurring_types` to `OPTIONS` and add a test verifying choosing `Weekly` sends `recurring_type_id` in `createJob`.

17. **Update `docs/architecture/0025-Recurring-Cleaning-Jobs.md`** status line if all three tickets are now done (or note `T3C-F112` implemented).

**Gate (Full for F112):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** Zero lint errors, zero type errors, Prettier check passes, and all Vitest tests pass without `.env.local`.

---

## Rollback

- Revert edits to `cleanerHours.ts`, `src/types/db.ts`, `src/features/cleaning-jobs/`, and `docs/architecture/0025-Recurring-Cleaning-Jobs.md`.
- Remove `src/shared/date-range/`, `src/shared/recurring-job/`, `JobRecurringFields.tsx`, and `JobRecurringFields.test.tsx`.

## Conventional commits

Branch: `feat/T3C-B111-F112-F113-Recurring-Cleaning-Jobs` from `main` (continuing after `T3C-B111`).

1. `refactor(web): extract shared daterange helpers` (`src/shared/date-range/`, `src/features/cleaners/utils/cleanerHours.ts`) — `Refs: T3C-F112`
2. `feat(web): add reusable recurring-job scheduling and post-Done check module` (`src/types/db.ts`, `src/shared/recurring-job/`) — `Refs: T3C-F112`
3. `feat(web): tag recurring jobs and trigger post-Done scheduling prompt` (`src/features/cleaning-jobs/`) — `Refs: T3C-F112`
4. `docs(agents): document recurring job frontend components` (`docs/architecture/0025-Recurring-Cleaning-Jobs.md`) — `Refs: T3C-F112`

PR title: `feat(web): tag recurring jobs and prompt after Done`
