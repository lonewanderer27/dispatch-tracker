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
