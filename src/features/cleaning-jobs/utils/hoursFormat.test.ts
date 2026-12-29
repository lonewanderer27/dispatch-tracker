import { describe, expect, it } from 'vitest'
import {
  CUSTOM_REASON_VALUE,
  EXTENSION_HOUR_SUGGESTIONS,
  EXTENSION_REASON_OPTIONS,
  formatExtendDelta,
  formatHours,
} from '@/features/cleaning-jobs/utils/hoursFormat'

describe('formatHours', () => {
  it('uses singular hr for 1 and plural hrs for other values', () => {
    expect(formatHours(1)).toBe('1 hr')
    expect(formatHours(0.5)).toBe('0.5 hrs')
    expect(formatHours(4)).toBe('4 hrs')
    expect(formatHours(5.5)).toBe('5.5 hrs')
    expect(formatHours(5.25)).toBe('5.25 hrs')
    expect(formatHours(5.0)).toBe('5 hrs')
  })

  it('formats extend deltas with a leading plus sign', () => {
    expect(formatExtendDelta(0.5)).toBe('+0.5 hrs')
    expect(formatExtendDelta(1)).toBe('+1 hr')
    expect(formatExtendDelta(2)).toBe('+2 hrs')
  })

  it('includes suggested hours and preset reasons ending with Custom', () => {
    expect(EXTENSION_HOUR_SUGGESTIONS.length).toBeGreaterThanOrEqual(4)
    expect(EXTENSION_REASON_OPTIONS.at(-1)?.value).toBe(CUSTOM_REASON_VALUE)
  })
})
