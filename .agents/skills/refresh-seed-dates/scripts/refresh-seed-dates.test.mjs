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
