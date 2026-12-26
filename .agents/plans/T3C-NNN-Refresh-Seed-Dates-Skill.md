# T3C-NNN Add a skill to refresh seed dates for demos

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- The local seed data in `supabase/seeds/13_cleaning_jobs.sql`, `supabase/seeds/23_invoices.sql`, and `supabase/seeds/26_recurring_cleaning_jobs.sql` uses absolute dates from August–December 2026 (`docs/architecture/0006-Local-Seed-Data.md`).
- When presenting or testing the Cleaning Jobs list with the **This week** (`current_week`) or **Next month** (`next_month`) date filters after that window passes, both filters return empty unless the seed schedules are updated relative to the current date—and the seeded invoices (`23_invoices.sql`) should shift in lockstep so they reflect the updated `Done` cleaning jobs.
- Adding a workspace skill (`.agents/skills/refresh-seed-dates/`) with a deterministic Node helper script lets any developer or agent shift the seeded cleaning job schedules, linked invoice dates/numbers/notes, and recurring `effective_period` bounds to match the current week and next month without breaking any pgTAP or Playwright E2E assertions.

## Facts (verified 2026-12-26)

1. `.agents/skills/` currently contains two workspace skills (`atomic-commits/SKILL.md` and `pr-description/SKILL.md`).
2. `supabase/migrations/0097_payment_rpcs_and_list_columns.sql` lines 640–650 define `get_cleaning_jobs` relative date ranges in the caller's time zone `v_tz`:
   - `current_week`: `[date_trunc('week', v_today), date_trunc('week', v_today) + interval '7 days')` (ISO Monday 00:00 through Sunday 23:59).
   - `next_month`: `[date_trunc('month', v_today) + interval '1 month', date_trunc('month', v_today) + interval '2 months')` (1st of next month 00:00 up to the 1st of the month after).
3. `supabase/seeds/13_cleaning_jobs.sql` lines 17–60 insert 44 cleaning jobs (`e3000000-0000-0000-0000-000000000001`..`0418`):
   - 38 `Done` jobs (`2026-08-10` to `2026-11-25`, with `0054` at `2026-11-20 09:00` and `0066` at `2026-11-25 09:00`).
   - 3 `In Progress` / `Booked` jobs originally in the `2026-11-23` week: `0073` (`2026-11-27 09:00`, `In Progress`), `0071` (`2026-11-27 13:00`, `In Progress`), `0078` (`2026-11-28 00:00`, `Booked`).
   - 3 `Confirmed` / `Booked` jobs originally in December 2026: `0001` (`2026-12-10 09:00`, `Confirmed`), `0002` (`2026-12-22 10:00`, `Booked`), `0003` (`2026-12-24 09:00`, `Confirmed`).
4. `supabase/seeds/16_cleaning_feedbacks.sql` line 6 sets `created_at` dynamically as `j.schedule + interval '1 day'`.
5. `supabase/seeds/23_invoices.sql` seeds 4 demo invoices (`f1000000-0000-0000-0000-000000000001`..`0004`):
   - `0001` (Draft): `'TT-20261201-01'`, `2026-12-01`, due `2026-12-15`.
   - `0002` (Sent, billed to Maids in Pink): `'TT-20261115-01'`, `2026-11-15`, due `2026-11-29`, notes `'Weekly cleans for November.'`, linked in `invoice_cleaning_jobs` to `Done` jobs `e3...0007` (originally `2026-11-03`) and `e3...0193` (originally `2026-09-25`).
   - `0003` (Paid): `'TT-20261101-01'`, `2026-11-01`, due `2026-11-15`, `payments` row `f2...0001` and `invoices.paid_on` set to `'2026-11-10'`.
   - `0004` (Void): `'TT-20261020-01'`, `2026-10-20`, `due_date` `null`.
6. `supabase/seeds/26_recurring_cleaning_jobs.sql` lines 24–51 link 16 jobs across 8 recurring series (`42000000-0000-0000-0000-000000000001`..`0008`) with `effective_period` ranges (`[2026-10-01,)`, `[2026-09-01,2026-10-31]`, `[2026-11-01,2026-12-31]`, `null`, `[2026-12-01,)`, `[2026-12-01,2027-06-30]`, `null`, `(,2027-03-31]`).
7. Existing tests impose these invariants on the seed data:
   - `supabase/tests/database/seed_cleaning_jobs.test.sql`: asserts 44 jobs and 38 `Done` jobs.
   - `supabase/tests/database/seed_recurring_cleaning_jobs.test.sql`: asserts 16 rows, all 4 `recurring_types`, `0073` is `Weekly`, and at least one `Done` recurring job has `next_cleaning_job_id is null`.
   - `supabase/tests/database/cleaners_hours_seed.test.sql` line 13: asserts `25_cleaners_hours.sql` covers `'2026-12-21'::date` (it uses open-ended `daterange('2026-11-01', null, '[)')`).
   - `supabase/tests/database/invoices_seed.test.sql` lines 46–52: asserts `23_invoices.sql` invoice `f1...0003` has `'(2026-11-10,"Bank transfer",EFT-0001)'`.
   - `e2e/cleaning-jobs.spec.ts` lines 135–160: edits `e3000000-0000-0000-0000-000000000002` and expects it to appear on page 1 of `/cleaning-jobs` (default sort `schedule desc`, 10 rows per page).
8. `docs/architecture/0006-Local-Seed-Data.md` lines 72–76 document the absolute seed dates under `## Known limits`.

## Decisions already made (do not reopen)

- **Skill location:** `.agents/skills/refresh-seed-dates/SKILL.md` with a zero-dependency Node script at `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs` and a built-in `node:test` suite at `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs`.
- **Repeatable anchor math (idempotent across multiple runs):**
  - Given an anchor calendar date `YYYY-MM-DD` (default: local today, overridable via `--date YYYY-MM-DD`), compute `targetWeekMonday` (ISO Monday of that week) and `targetNextMonthStart` (1st of next calendar month).
  - Read `current0054Date` from row `e3000000-0000-0000-0000-000000000054` in `supabase/seeds/13_cleaning_jobs.sql` and compute `doneDeltaDays = diffDays(current0054Date, addDays(targetWeekMonday, -3))`. Shift all `Done` jobs except `0052` and `0066` by `doneDeltaDays` (preserving Series 1–4 cadences and `last_3_months`/`last_6_months` history).
  - Place **This week** jobs so `current_week` always looks realistic for the presentation day (`anchorDow`, Mon=0..Sun=6):
    - `0073` (`In Progress`, Weekly) and `0071` (`In Progress`) on `anchorYmd` (happening today).
    - `0078` (`Booked`, Recurring) later in the same week (`weekMonday + 5` on Mon–Fri, `weekMonday + 6` on Sat–Sun).
    - `0066` (`Done`, Recurring) and `0052` (`Done`, Diamond MIP) earlier in **This week** when those days are already in the past (`anchorDow >= 1` puts `0066` on `weekMonday` / `anchorDow - 1`; `anchorDow >= 2` also puts `0052` on `weekMonday + 1`), giving 3–5 jobs in **This week** across multiple statuses and companies while never placing a `Done` job in the future.
  - Place **Next month** jobs (`0001` 10th `09:00`, `0002` 22nd `10:00`, `0003` 24th `09:00`) inside `targetNextMonthStart` (`+ 9`, `+ 21`, `+ 23` days) so all months (including February) are valid, every time zone keeps them in `next_month`, and `0002` remains #2 newest (on page 1 for `e2e/cleaning-jobs.spec.ts`).
  - Recompute `effective_period` in `supabase/seeds/26_recurring_cleaning_jobs.sql` directly from the updated job dates per `series_id`.
  - Update `supabase/seeds/23_invoices.sql` so invoice numbers (`TT-YYYYMMDD-01`), `invoice_date`, `due_date`, `paid_on` (on both `payments` and `invoices`), and the month name in `f1...0002` notes (`Weekly cleans for <Month>.`) reflect the shifted `Done` jobs (`0007` & `0193`) and current presentation date:
    - `f1...0001` (Draft): `invoice_date = anchorYmd`, `due_date = anchorYmd + 14`.
    - `f1...0002` (Sent, covering `Done` jobs `0007` & `0193`): `invoice_date = job0007Date + 12` (`weekMonday - 8`), `due_date = invoice_date + 14`, `notes = 'Weekly cleans for <Month(job0007Date)>.'`.
    - `f1...0003` (Paid): `invoice_date = weekMonday - 22`, `due_date = invoice_date + 14`, `paid_on = invoice_date + 9`.
    - `f1...0004` (Void): `invoice_date = weekMonday - 34`, `due_date = null`.
- **Update `supabase/tests/database/invoices_seed.test.sql` to avoid a hardcoded `paid_on` literal:** replace `'2026-11-10'` on line 51 with `i.paid_on = p.paid_on` and `p.paid_on >= i.invoice_date` so the pgTAP suite stays green regardless of when `refresh-seed-dates` runs.
- **Leave `25_cleaners_hours.sql` untouched:** `25_cleaners_hours.sql` is open-ended `[2026-11-01,)` and already covers all future dates while satisfying `cleaners_hours_seed.test.sql`.
- **Do not commit shifted seed dates in the skill-creation commit:** creating the skill adds `.agents/skills/refresh-seed-dates/*`, updates `supabase/tests/database/invoices_seed.test.sql`, and updates `docs/architecture/0006-Local-Seed-Data.md`; running the skill against `supabase/seeds/` is a local presentation action unless the user explicitly asks to commit refreshed seed dates.

### Open questions (do not block)

- None.

## Out of scope

- Changing invoice amounts, line items, or linked `invoice_cleaning_jobs` UUIDs in `supabase/seeds/23_invoices.sql`.
- Modifying `supabase/seeds/25_cleaners_hours.sql`, `supabase/migrations/`, or any `src/` application code.
- Adding a new `pnpm` script in `package.json` or running `refresh-seed-dates` automatically in CI.

---

## Steps

0. **Baseline.** Verify `.agents/skills/refresh-seed-dates` does not exist yet and `node --version` is v22+ (for `node:test`).

   - **Gate:** `test ! -e .agents/skills/refresh-seed-dates && node --version`
   - **Expect:** exits 0 and prints Node version (e.g., `v24.x.x`). If `.agents/skills/refresh-seed-dates` already exists, **stop and report**.

1. **Create `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs`.**

```js
#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const JOBS_SEED_REL = 'supabase/seeds/13_cleaning_jobs.sql'
const INVOICES_SEED_REL = 'supabase/seeds/23_invoices.sql'
const RECURRING_SEED_REL = 'supabase/seeds/26_recurring_cleaning_jobs.sql'

const JOB_LINE_RE =
  /^(\s*\('(e3000000-0000-0000-0000-00000000\d{4})',\s*')(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(',\s*'e1000000-[^']+',\s*'e2000000-[^']+',\s*'(Confirmed|Booked|In Progress|Done)')/gm

const INVOICE_LINE_RE =
  /^(\s*\('(f1000000-0000-0000-0000-00000000000[1-4])',\s*')TT-\d{8}-01(',\s*')\d{4}-\d{2}-\d{2}(',\s*)('\d{4}-\d{2}-\d{2}'|null)(,\s*)('[^']*'|null)(,)/gm

const PAYMENT_PAID_ON_RE =
  /(select\s+'f2000000-0000-0000-0000-000000000001'::uuid,\s*i\.id,\s*i\.total,\s*')\d{4}-\d{2}-\d{2}('::date,)/

const INVOICE_PAID_ON_RE = /(paid_on\s*=\s*')\d{4}-\d{2}-\d{2}(')/

const RECURRING_LINE_RE =
  /^(\s*\('41000000-0000-0000-0000-00000000\d{4}',\s*'(e3000000-0000-0000-0000-00000000\d{4})',\s*'(42000000-0000-0000-0000-00000000\d{4})',\s*'[^']+',\s*)('[^']+'|null)(\s*,)/gm

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const JOB_0007 = 'e3000000-0000-0000-0000-000000000007'
const JOB_0052 = 'e3000000-0000-0000-0000-000000000052'
const JOB_0054 = 'e3000000-0000-0000-0000-000000000054'
const JOB_0066 = 'e3000000-0000-0000-0000-000000000066'
const JOB_0073 = 'e3000000-0000-0000-0000-000000000073'
const JOB_0071 = 'e3000000-0000-0000-0000-000000000071'
const JOB_0078 = 'e3000000-0000-0000-0000-000000000078'
const JOB_0001 = 'e3000000-0000-0000-0000-000000000001'
const JOB_0002 = 'e3000000-0000-0000-0000-000000000002'
const JOB_0003 = 'e3000000-0000-0000-0000-000000000003'

const JOB_0117 = 'e3000000-0000-0000-0000-000000000117'
const JOB_0240 = 'e3000000-0000-0000-0000-000000000240'
const JOB_0189 = 'e3000000-0000-0000-0000-000000000189'
const JOB_0004 = 'e3000000-0000-0000-0000-000000000004'
const JOB_0050 = 'e3000000-0000-0000-0000-000000000050'

function pad2(n) {
  return String(n).padStart(2, '0')
}

export function parseYmd(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) throw new Error(`Invalid YYYY-MM-DD date: ${ymd}`)
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    throw new Error(`Invalid calendar date: ${ymd}`)
  }
  return { y, m: mo, d }
}

function toUtcDate(ymd) {
  const { y, m, d } = parseYmd(ymd)
  return new Date(Date.UTC(y, m - 1, d))
}

function formatYmd(dt) {
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

export function addDays(ymd, days) {
  const dt = toUtcDate(ymd)
  dt.setUTCDate(dt.getUTCDate() + days)
  return formatYmd(dt)
}

export function diffDays(fromYmd, toYmd) {
  return Math.round((toUtcDate(toYmd).getTime() - toUtcDate(fromYmd).getTime()) / 86_400_000)
}

export function isoWeekMonday(ymd) {
  const dt = toUtcDate(ymd)
  const dow = (dt.getUTCDay() + 6) % 7 // Mon=0 .. Sun=6
  return addDays(ymd, -dow)
}

export function monthStart(ymd) {
  const { y, m } = parseYmd(ymd)
  return `${y}-${pad2(m)}-01`
}

export function addMonths(ymd, months) {
  const { y, m } = parseYmd(ymd)
  return formatYmd(new Date(Date.UTC(y, m - 1 + months, 1)))
}

export function monthEnd(ymd) {
  const { y, m } = parseYmd(ymd)
  return formatYmd(new Date(Date.UTC(y, m, 0)))
}

export function localTodayYmd(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

export function updateCleaningJobsSql(sql, anchorYmd) {
  const currentDates = new Map()
  for (const match of sql.matchAll(JOB_LINE_RE)) {
    currentDates.set(match[2], match[3])
  }
  if (currentDates.size !== 44) {
    throw new Error(`Expected 44 cleaning job rows in ${JOBS_SEED_REL}, found ${currentDates.size}`)
  }
  const current0054 = currentDates.get(JOB_0054)
  if (!current0054) {
    throw new Error(`Missing anchor job ${JOB_0054} in ${JOBS_SEED_REL}`)
  }

  const weekMonday = isoWeekMonday(anchorYmd)
  const anchorDow = diffDays(weekMonday, anchorYmd) // Mon=0 .. Sun=6
  const nextMonthStart = addMonths(monthStart(anchorYmd), 1)
  const doneDeltaDays = diffDays(current0054, addDays(weekMonday, -3))

  const thisWeek0052 = anchorDow >= 2 ? addDays(weekMonday, 1) : addDays(weekMonday, -6)
  const thisWeek0066 =
    anchorDow === 0 ? addDays(weekMonday, -2) : anchorDow <= 2 ? weekMonday : addDays(anchorYmd, -2)
  const thisWeek0078 = addDays(weekMonday, anchorDow <= 4 ? 5 : 6)

  const fixedDates = new Map([
    [JOB_0052, thisWeek0052],
    [JOB_0066, thisWeek0066],
    [JOB_0073, anchorYmd],
    [JOB_0071, anchorYmd],
    [JOB_0078, thisWeek0078],
    [JOB_0001, addDays(nextMonthStart, 9)],
    [JOB_0002, addDays(nextMonthStart, 21)],
    [JOB_0003, addDays(nextMonthStart, 23)],
  ])

  const weekEnd = addDays(weekMonday, 6)
  const updatedDates = new Map()
  const summary = []

  const updatedSql = sql.replace(JOB_LINE_RE, (_full, prefix, id, date, time, suffix, status) => {
    const newDate = fixedDates.get(id) ?? addDays(date, doneDeltaDays)
    updatedDates.set(id, newDate)
    if (newDate >= weekMonday && newDate <= weekEnd) {
      summary.push({ id, bucket: 'This week', status, schedule: `${newDate} ${time}` })
    } else if ([JOB_0001, JOB_0002, JOB_0003].includes(id)) {
      summary.push({ id, bucket: 'Next month', status, schedule: `${newDate} ${time}` })
    }
    return `${prefix}${newDate} ${time}${suffix}`
  })

  return { updatedSql, updatedDates, summary, weekMonday, nextMonthStart }
}

function getJobDate(jobDates, id) {
  const date = jobDates.get(id)
  if (!date) throw new Error(`Missing updated date for job ${id}`)
  return date
}

function monthName(ymd) {
  const { m } = parseYmd(ymd)
  return MONTH_NAMES[m - 1]
}

function formatInvoiceNumber(ymd) {
  return `TT-${ymd.replaceAll('-', '')}-01`
}

export function updateInvoicesSql(sql, anchorYmd, weekMonday, jobDates) {
  const job0007Date = getJobDate(jobDates, JOB_0007)
  const sentInvoiceDate = addDays(job0007Date, 12)
  const paidInvoiceDate = addDays(weekMonday, -22)
  const paidOnDate = addDays(paidInvoiceDate, 9)
  const voidInvoiceDate = addDays(weekMonday, -34)

  const plan = new Map([
    [
      'f1000000-0000-0000-0000-000000000001',
      { invoiceDate: anchorYmd, dueDate: `'${addDays(anchorYmd, 14)}'`, notes: null },
    ],
    [
      'f1000000-0000-0000-0000-000000000002',
      {
        invoiceDate: sentInvoiceDate,
        dueDate: `'${addDays(sentInvoiceDate, 14)}'`,
        notes: `'Weekly cleans for ${monthName(job0007Date)}.'`,
      },
    ],
    [
      'f1000000-0000-0000-0000-000000000003',
      { invoiceDate: paidInvoiceDate, dueDate: `'${addDays(paidInvoiceDate, 14)}'`, notes: null },
    ],
    [
      'f1000000-0000-0000-0000-000000000004',
      { invoiceDate: voidInvoiceDate, dueDate: 'null', notes: null },
    ],
  ])

  let count = 0
  let nextSql = sql.replace(INVOICE_LINE_RE, (_full, p1, id, p2, p3, _oldDue, p4, oldNotes, p5) => {
    count += 1
    const entry = plan.get(id)
    if (!entry) throw new Error(`Unexpected invoice id ${id}`)
    const invNum = formatInvoiceNumber(entry.invoiceDate)
    const nextNotes = entry.notes ?? oldNotes
    return `${p1}${invNum}${p2}${entry.invoiceDate}${p3}${entry.dueDate}${p4}${nextNotes}${p5}`
  })

  if (count !== 4) {
    throw new Error(`Expected 4 invoice rows in ${INVOICES_SEED_REL}, found ${count}`)
  }
  if (!PAYMENT_PAID_ON_RE.test(nextSql)) {
    throw new Error(`Missing payment paid_on row in ${INVOICES_SEED_REL}`)
  }
  if (!INVOICE_PAID_ON_RE.test(nextSql)) {
    throw new Error(`Missing invoice paid_on update in ${INVOICES_SEED_REL}`)
  }

  nextSql = nextSql.replace(PAYMENT_PAID_ON_RE, `$1${paidOnDate}$2`)
  nextSql = nextSql.replace(INVOICE_PAID_ON_RE, `$1${paidOnDate}$2`)

  return { updatedSql: nextSql, sentInvoiceDate, paidOnDate }
}

export function updateRecurringSql(sql, jobDates) {
  const periodsBySeries = new Map([
    ['42000000-0000-0000-0000-000000000001', `'[${monthStart(getJobDate(jobDates, JOB_0117))},)'`],
    [
      '42000000-0000-0000-0000-000000000002',
      `'[${monthStart(getJobDate(jobDates, JOB_0240))},${monthEnd(getJobDate(jobDates, JOB_0189))}]'`,
    ],
    [
      '42000000-0000-0000-0000-000000000003',
      `'[${monthStart(getJobDate(jobDates, JOB_0004))},${monthEnd(addMonths(monthStart(getJobDate(jobDates, JOB_0050)), 1))}]'`,
    ],
    ['42000000-0000-0000-0000-000000000004', 'null'],
    ['42000000-0000-0000-0000-000000000005', `'[${monthStart(getJobDate(jobDates, JOB_0001))},)'`],
    [
      '42000000-0000-0000-0000-000000000006',
      `'[${monthStart(getJobDate(jobDates, JOB_0003))},${monthEnd(addMonths(monthStart(getJobDate(jobDates, JOB_0003)), 6))}]'`,
    ],
    ['42000000-0000-0000-0000-000000000007', 'null'],
    [
      '42000000-0000-0000-0000-000000000008',
      `'(,${monthEnd(addMonths(monthStart(getJobDate(jobDates, JOB_0078)), 4))}]'`,
    ],
  ])

  let count = 0
  const updatedSql = sql.replace(
    RECURRING_LINE_RE,
    (_full, prefix, _jobId, seriesId, _oldPeriod, suffix) => {
      count += 1
      const nextPeriod = periodsBySeries.get(seriesId)
      if (!nextPeriod) throw new Error(`Unknown recurring series ${seriesId}`)
      return `${prefix}${nextPeriod}${suffix}`
    },
  )

  if (count !== 16) {
    throw new Error(`Expected 16 recurring rows in ${RECURRING_SEED_REL}, found ${count}`)
  }

  return updatedSql
}

function parseArgs(argv) {
  let date = localTodayYmd()
  let dryRun = false
  let root = process.cwd()

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--date') {
      const value = argv[i + 1]
      if (!value) throw new Error('--date requires a YYYY-MM-DD value')
      parseYmd(value)
      date = value
      i += 1
    } else if (arg === '--root') {
      const value = argv[i + 1]
      if (!value) throw new Error('--root requires a directory path')
      root = value
      i += 1
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return { date, dryRun, root }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { date, dryRun, root } = parseArgs(process.argv.slice(2))
  const jobsPath = resolve(root, JOBS_SEED_REL)
  const invoicesPath = resolve(root, INVOICES_SEED_REL)
  const recurringPath = resolve(root, RECURRING_SEED_REL)

  const jobsSql = readFileSync(jobsPath, 'utf8')
  const invoicesSql = readFileSync(invoicesPath, 'utf8')
  const recurringSql = readFileSync(recurringPath, 'utf8')

  const {
    updatedSql: nextJobsSql,
    updatedDates,
    summary,
    weekMonday,
    nextMonthStart,
  } = updateCleaningJobsSql(jobsSql, date)
  const {
    updatedSql: nextInvoicesSql,
    sentInvoiceDate,
    paidOnDate,
  } = updateInvoicesSql(invoicesSql, date, weekMonday, updatedDates)
  const nextRecurringSql = updateRecurringSql(recurringSql, updatedDates)

  if (!dryRun) {
    writeFileSync(jobsPath, nextJobsSql, 'utf8')
    writeFileSync(invoicesPath, nextInvoicesSql, 'utf8')
    writeFileSync(recurringPath, nextRecurringSql, 'utf8')
  }

  console.log(
    `${dryRun ? '[dry-run] ' : ''}Anchor: ${date} | This week: ${weekMonday}..${addDays(weekMonday, 6)} | Next month: ${nextMonthStart}..${monthEnd(nextMonthStart)}`,
  )
  for (const row of summary) {
    console.log(`  ${row.bucket.padEnd(10)} ${row.schedule}  ${row.status.padEnd(11)}  ${row.id}`)
  }
  console.log(
    `  Invoices   draft=${date}, sent=${sentInvoiceDate} (Done jobs ...0007/...0193), paid_on=${paidOnDate}`,
  )
}
```

- **Gate:** `pnpm exec prettier --check .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs`
- **Expect:** `All matched files use Prettier code style.`

2. **Create `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs`.**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import {
  addDays,
  isoWeekMonday,
  monthEnd,
  monthStart,
  updateCleaningJobsSql,
  updateInvoicesSql,
  updateRecurringSql,
} from './refresh-seed-dates.mjs'

const ROOT = resolve(import.meta.dirname, '../../../..')
const JOBS_SQL = readFileSync(resolve(ROOT, 'supabase/seeds/13_cleaning_jobs.sql'), 'utf8')
const INVOICES_SQL = readFileSync(resolve(ROOT, 'supabase/seeds/23_invoices.sql'), 'utf8')
const RECURRING_SQL = readFileSync(
  resolve(ROOT, 'supabase/seeds/26_recurring_cleaning_jobs.sql'),
  'utf8',
)

test('places 3 jobs in This week and 3 jobs in Next month across dates and Feb boundaries', () => {
  for (const anchor of ['2026-12-26', '2026-12-30', '2027-01-15', '2027-02-28']) {
    const { updatedDates, weekMonday, nextMonthStart } = updateCleaningJobsSql(JOBS_SQL, anchor)
    assert.equal(updatedDates.size, 44)

    const weekEnd = addDays(weekMonday, 6)
    const nextMonthEnd = monthEnd(nextMonthStart)

    for (const id of [
      'e3000000-0000-0000-0000-000000000073',
      'e3000000-0000-0000-0000-000000000071',
      'e3000000-0000-0000-0000-000000000078',
    ]) {
      const d = updatedDates.get(id)
      assert.ok(d >= weekMonday && d <= weekEnd, `${id} (${d}) in ${weekMonday}..${weekEnd}`)
    }

    for (const id of [
      'e3000000-0000-0000-0000-000000000001',
      'e3000000-0000-0000-0000-000000000002',
      'e3000000-0000-0000-0000-000000000003',
    ]) {
      const d = updatedDates.get(id)
      assert.ok(
        d >= nextMonthStart && d <= nextMonthEnd,
        `${id} (${d}) in ${nextMonthStart}..${nextMonthEnd}`,
      )
    }

    assert.ok(
      updatedDates.get('e3000000-0000-0000-0000-000000000066') < anchor,
      'latest Done job stays strictly before anchor date',
    )
    assert.ok(
      updatedDates.get('e3000000-0000-0000-0000-000000000052') < anchor,
      'This-week Done job ...0052 stays strictly before anchor date',
    )
    assert.ok(
      updatedDates.get('e3000000-0000-0000-0000-000000000002') >
        updatedDates.get('e3000000-0000-0000-0000-000000000078'),
      'E2E job ...0002 stays in top 2 newest jobs',
    )
  }
})

test('populates realistic counts for This week and This month on Sat and mid-month', () => {
  const dec26 = updateCleaningJobsSql(JOBS_SQL, '2026-12-26')
  const decWeek = [...dec26.updatedDates.values()].filter(
    (d) => d >= dec26.weekMonday && d <= addDays(dec26.weekMonday, 6),
  )
  const decMonth = [...dec26.updatedDates.values()].filter(
    (d) => d >= '2026-12-01' && d <= '2026-12-31',
  )
  assert.equal(decWeek.length, 5)
  assert.ok(decMonth.length >= 10, `expected >= 10 Dec jobs, got ${decMonth.length}`)

  const jan15 = updateCleaningJobsSql(JOBS_SQL, '2027-01-15')
  const janWeek = [...jan15.updatedDates.values()].filter(
    (d) => d >= jan15.weekMonday && d <= addDays(jan15.weekMonday, 6),
  )
  const janMonth = [...jan15.updatedDates.values()].filter(
    (d) => d >= '2027-01-01' && d <= '2027-01-31',
  )
  assert.equal(janWeek.length, 5)
  assert.ok(janMonth.length >= 8, `expected >= 8 Jan jobs, got ${janMonth.length}`)
})

test('is idempotent on repeat runs and repeatable across future months', () => {
  const first = updateCleaningJobsSql(JOBS_SQL, '2027-01-14')
  const firstRecurring = updateRecurringSql(RECURRING_SQL, first.updatedDates)

  const sameDayAgain = updateCleaningJobsSql(first.updatedSql, '2027-01-14')
  assert.equal(sameDayAgain.updatedSql, first.updatedSql)
  assert.equal(updateRecurringSql(firstRecurring, sameDayAgain.updatedDates), firstRecurring)

  const laterMonth = updateCleaningJobsSql(first.updatedSql, '2027-06-09')
  const directLater = updateCleaningJobsSql(JOBS_SQL, '2027-06-09')
  assert.equal(laterMonth.updatedSql, directLater.updatedSql)
  assert.equal(
    updateRecurringSql(firstRecurring, laterMonth.updatedDates),
    updateRecurringSql(RECURRING_SQL, directLater.updatedDates),
  )
})

test('updates recurring effective_period ranges to contain Series 5 and Series 6', () => {
  const { updatedDates } = updateCleaningJobsSql(JOBS_SQL, '2027-03-11')
  const nextRecurring = updateRecurringSql(RECURRING_SQL, updatedDates)
  const expectedStart = monthStart(updatedDates.get('e3000000-0000-0000-0000-000000000001'))
  assert.match(nextRecurring, new RegExp(`\\[${expectedStart},\\)`))
  assert.equal(isoWeekMonday('2027-03-11'), '2027-03-08')
})

test('updates 23_invoices.sql dates, numbers, paid_on, and Done-job month note idempotently', () => {
  const first = updateCleaningJobsSql(JOBS_SQL, '2026-12-26')
  const inv1 = updateInvoicesSql(INVOICES_SQL, '2026-12-26', first.weekMonday, first.updatedDates)
  assert.match(inv1.updatedSql, /'TT-20261226-01', '2026-12-26', '2027-01-09'/)
  assert.match(
    inv1.updatedSql,
    /'TT-20261213-01', '2026-12-13', '2026-12-27', 'Weekly cleans for December\.'/,
  )
  assert.match(inv1.updatedSql, /'2026-12-08'::date/)
  assert.match(inv1.updatedSql, /paid_on = '2026-12-08'/)

  const invAgain = updateInvoicesSql(
    inv1.updatedSql,
    '2026-12-26',
    first.weekMonday,
    first.updatedDates,
  )
  assert.equal(invAgain.updatedSql, inv1.updatedSql)

  const second = updateCleaningJobsSql(first.updatedSql, '2027-03-11')
  const invLater = updateInvoicesSql(
    inv1.updatedSql,
    '2027-03-11',
    second.weekMonday,
    second.updatedDates,
  )
  const invDirect = updateInvoicesSql(
    INVOICES_SQL,
    '2027-03-11',
    second.weekMonday,
    second.updatedDates,
  )
  assert.equal(invLater.updatedSql, invDirect.updatedSql)
})
```

- **Gate:** `node --test .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs && pnpm exec prettier --check .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs`
- **Expect:** all 5 tests pass (`# pass 5`, `# fail 0`) and Prettier reports `All matched files use Prettier code style.`

3. **Create `.agents/skills/refresh-seed-dates/SKILL.md`.**

````markdown
---
name: refresh-seed-dates
description: >-
  Shifts the dates in local seed data (13_cleaning_jobs.sql, 23_invoices.sql,
  and 26_recurring_cleaning_jobs.sql) relative to today so Cleaning Jobs filters
  for This week and Next month show realistic jobs and invoices reflect the
  shifted Done jobs. Use when the user asks to refresh, update, or shift seed
  dates for demos, presentations, This week, or Next month.
---

# Refresh Seed Dates

Update `supabase/seeds/13_cleaning_jobs.sql`, `supabase/seeds/23_invoices.sql`,
and `supabase/seeds/26_recurring_cleaning_jobs.sql` so **This week** and **Next
month** in Cleaning Jobs always contain scheduled jobs, invoices reflect the
shifted `Done` jobs, and all 38 `Done` jobs, recurring series bounds,
`25_cleaners_hours.sql`, and pgTAP / Playwright E2E invariants stay intact.

## Steps

1. **Preview the date shift first** (local today by default, or pass
   `--date YYYY-MM-DD` if the user requests a specific presentation date):

   ```bash
   node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs --dry-run
   ```

2. **Apply the update to the seed files**:

   ```bash
   node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs
   ```

   Inspect `git diff supabase/seeds/` to confirm only `13_cleaning_jobs.sql`,
   `23_invoices.sql`, and `26_recurring_cleaning_jobs.sql` changed.

3. **Reload the local database** (note: `pnpm db:reset` replaces local
   database state with the seeds; check `supabase status` first or ask the user
   if they have unsaved local test data):

   ```bash
   pnpm db:reset
   ```

4. **Verify all database tests pass**:

   ```bash
   pnpm test:db
   ```

5. **Report what is ready to present**: list the updated **This week** (3–5 jobs
   across `Done`, `In Progress`, and `Booked`), **Next month** (3 jobs: `0001`,
   `0002`, `0003`), and invoice summary (`23_invoices.sql`), and note that
   `supabase/seeds/` has uncommitted local changes (do not commit them unless
   the user asks).
````

- **Gate:** `pnpm exec prettier --check .agents/skills/refresh-seed-dates/SKILL.md`
- **Expect:** `All matched files use Prettier code style.`

4. **Parameterize `paid_on` in `supabase/tests/database/invoices_seed.test.sql` so refreshed invoice dates pass `pnpm test:db`.**
   - Find (anchor line `'(2026-11-10,"Bank transfer",EFT-0001)',`):

```sql
select is(
  (select (i.paid_on, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(2026-11-10,"Bank transfer",EFT-0001)',
  'the paid invoice has its paid_on and payment row details'
);
```

- Replace with:

```sql
select is(
  (select (i.paid_on = p.paid_on, p.paid_on >= i.invoice_date, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = 'f1000000-0000-0000-0000-000000000003'),
  '(t,t,"Bank transfer",EFT-0001)',
  'the paid invoice has its paid_on and payment row details'
);
```

- **Gate:** `pnpm test:db` (if local Supabase is running; otherwise run after Step 6 when Docker is started)
- **Expect:** `supabase/tests/database/invoices_seed.test.sql` passes (`All tests successful`).

5. **Document the new skill in `docs/architecture/0006-Local-Seed-Data.md`.**
   - Find (anchor line `- The dates are absolute (August to December 2026), so relative filters such as "current week" show`):

```markdown
- The dates are absolute (August to December 2026), so relative filters such as "current week" show
  data only around those dates.
```

- Replace with:

```markdown
- The committed seed dates are absolute (August to December 2026), so relative filters such as
  "This week" and "Next month" only show data around those dates unless refreshed locally using
  the `refresh-seed-dates` skill (`.agents/skills/refresh-seed-dates/SKILL.md`).
```

- **Gate:** `pnpm exec prettier --check docs/architecture/0006-Local-Seed-Data.md`
- **Expect:** `All matched files use Prettier code style.`

6. **Final verification (without mutating tracked seed files).**
   - Run the dry-run CLI against the repo, the unit tests, and Prettier on all touched files:
   - **Gate:** `node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs --dry-run && node --test .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs && pnpm exec prettier --check .agents/skills/refresh-seed-dates/SKILL.md .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs docs/architecture/0006-Local-Seed-Data.md && git diff --stat supabase/seeds/`
   - **Expect:** `--dry-run` prints 3–5 `This week` rows, 3 `Next month` rows, and the updated invoice summary; `node --test` passes 5/5; Prettier passes; and `git diff --stat supabase/seeds/` is empty.
   - _(Optional live smoke check if user asks to also run the skill right after creating it)_: run `node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs && pnpm db:reset && pnpm test:db`.

## Rollback

- Remove `.agents/skills/refresh-seed-dates/` and revert `supabase/tests/database/invoices_seed.test.sql` and `docs/architecture/0006-Local-Seed-Data.md`.
- If the script was executed against `supabase/seeds/`, run `git checkout -- supabase/seeds/13_cleaning_jobs.sql supabase/seeds/23_invoices.sql supabase/seeds/26_recurring_cleaning_jobs.sql && pnpm db:reset`.

## Conventional commits

- Branch: `feat/T3C-NNN-refresh-seed-dates-skill`
- PR title: `feat(agents): add refresh-seed-dates skill for demos`

1. `feat(agents): add refresh-seed-dates skill and script` (49/72 chars)
   - Files: `.agents/skills/refresh-seed-dates/SKILL.md`, `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs`
   - Footer: `Refs: T3C-NNN` and `Co-Authored-By: ...`
2. `test(agents): add unit tests for refresh-seed-dates script` (55/72 chars)
   - Files: `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.test.mjs`
   - Footer: `Refs: T3C-NNN` and `Co-Authored-By: ...`
3. `test(db): parameterize paid_on check in invoices_seed test` (58/72 chars)
   - Files: `supabase/tests/database/invoices_seed.test.sql`
   - Footer: `Refs: T3C-NNN` and `Co-Authored-By: ...`
4. `docs(agents): note refresh-seed-dates skill in seed doc` (54/72 chars)
   - Files: `docs/architecture/0006-Local-Seed-Data.md`
   - Footer: `Refs: T3C-NNN` and `Co-Authored-By: ...`
