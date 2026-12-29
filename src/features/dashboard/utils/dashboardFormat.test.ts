import { describe, expect, it } from 'vitest'
import {
  formatMonthDayLabel,
  formatMonthLabel,
  formatPercentDelta,
  formatShortDayLabel,
  motifHex,
} from '@/features/dashboard/utils/dashboardFormat'

describe('dashboardFormat', () => {
  it('computes percent delta cleanly including zero baselines', () => {
    expect(formatPercentDelta(120, 100)).toEqual({ label: '+20%', direction: 'up' })
    expect(formatPercentDelta(75, 100)).toEqual({ label: '-25%', direction: 'down' })
    expect(formatPercentDelta(0, 0)).toEqual({ label: '0%', direction: 'flat' })
    expect(formatPercentDelta(50, 0)).toEqual({ label: 'New vs 0', direction: 'up' })
  })

  it('formats month and day labels in UTC without timezone drift', () => {
    expect(formatMonthLabel('2026-12-01')).toBe('Dec 2026')
    expect(formatShortDayLabel('2026-12-28')).toBe('Mon 28')
    expect(formatMonthDayLabel('2026-12-29')).toBe('Dec 29')
  })

  it('maps motifs to light and dark hex values with default fallback', () => {
    expect(motifHex('blue', 'light')).toBe('#1677ff')
    expect(motifHex('unknown', 'dark')).toBe('#a6a6a6')
  })
})
