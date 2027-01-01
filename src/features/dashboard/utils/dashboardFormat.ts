import { toColorMotif, type ColorMotif } from '@/shared/color-motif/colorMotif'

const LIGHT_MOTIF_HEX: Record<ColorMotif, string> = {
  default: '#8c8c8c',
  magenta: '#eb2f96',
  red: '#cf1322',
  volcano: '#fa541c',
  orange: '#fa8c16',
  gold: '#faad14',
  lime: '#7cb305',
  green: '#389e0d',
  cyan: '#08979c',
  blue: '#1677ff',
  geekblue: '#2f54eb',
  purple: '#722ed1',
}

const DARK_MOTIF_HEX: Record<ColorMotif, string> = {
  default: '#a6a6a6',
  magenta: '#f759ab',
  red: '#ff4d4f',
  volcano: '#ff7a45',
  orange: '#ffa940',
  gold: '#ffc53d',
  lime: '#a0d911',
  green: '#73d13d',
  cyan: '#36cfc9',
  blue: '#4096ff',
  geekblue: '#597ef7',
  purple: '#9254de',
}

export function motifHex(motif: string | null | undefined, mode: 'light' | 'dark'): string {
  const key = toColorMotif(motif)
  return mode === 'dark' ? DARK_MOTIF_HEX[key] : LIGHT_MOTIF_HEX[key]
}

export interface PercentDelta {
  label: string
  direction: 'up' | 'down' | 'flat'
}

/** Computes a formatted percent delta between current and previous values. */
export function formatPercentDelta(current: number, previous: number): PercentDelta {
  if (previous === 0) {
    if (current === 0) return { label: '0%', direction: 'flat' }
    return { label: 'New vs 0', direction: 'up' }
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100
  const rounded = Math.round(Math.abs(pct) * 10) / 10
  if (rounded === 0) return { label: '0%', direction: 'flat' }
  return pct > 0
    ? { label: `+${String(rounded)}%`, direction: 'up' }
    : { label: `-${String(rounded)}%`, direction: 'down' }
}

const MONTH_YEAR_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
})
const WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' })
const DAY_NUM_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric' })
const MONTH_DAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
})

/** Formats "YYYY-MM-DD" as "Dec 2026" in UTC so calendar months never shift across time zones. */
export function formatMonthLabel(monthStartIso: string): string {
  return MONTH_YEAR_FMT.format(new Date(`${monthStartIso}T00:00:00Z`))
}

/** Formats "YYYY-MM-DD" as "Mon 28" in UTC. */
export function formatShortDayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  return `${WEEKDAY_FMT.format(date)} ${DAY_NUM_FMT.format(date)}`
}

/** Formats "YYYY-MM-DD" as "Dec 28" in UTC. */
export function formatMonthDayLabel(isoDate: string): string {
  return MONTH_DAY_FMT.format(new Date(`${isoDate}T00:00:00Z`))
}

function formatRoundedAxis(value: number, prefix: string, suffix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0${suffix}`
  return `${prefix}${Math.round(value).toLocaleString('en-US')}${suffix}`
}

/** Formats axis currency ticks like "$0" or "$1,200". */
export function formatCurrencyAxis(value: number): string {
  return formatRoundedAxis(value, '$', '')
}

/** Formats axis percentage ticks like "0%" or "85%". */
export function formatPercentAxis(value: number): string {
  return formatRoundedAxis(value, '', '%')
}

/** Formats axis turnaround-day ticks like "0d" or "12d". */
export function formatDaysAxis(value: number): string {
  return formatRoundedAxis(value, '', 'd')
}

/** Formats axis hour ticks like "0h" or "40h". */
export function formatHoursAxis(value: number): string {
  return formatRoundedAxis(value, '', 'h')
}
