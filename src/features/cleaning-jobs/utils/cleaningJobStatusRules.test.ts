import { describe, expect, it } from 'vitest'
import {
  canTransitionToCancelled,
  isJobCancelled,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'

describe('isJobCancelled', () => {
  it('detects Cancelled by cleaning_status_id, status_id, or status_name', () => {
    expect(isJobCancelled({ cleaning_status_id: CANCELLED_CLEANING_STATUS_ID })).toBe(true)
    expect(isJobCancelled({ status_id: CANCELLED_CLEANING_STATUS_ID })).toBe(true)
    expect(isJobCancelled({ status_name: 'Cancelled' })).toBe(true)
  })

  it('returns false for non-cancelled or missing jobs', () => {
    expect(isJobCancelled(null)).toBe(false)
    expect(isJobCancelled({ cleaning_status_id: BOOKED_CLEANING_STATUS_ID })).toBe(false)
    expect(isJobCancelled({ status_name: 'Done' })).toBe(false)
  })
})

describe('canTransitionToCancelled', () => {
  it('allows Booked, Confirmed, and In Progress only', () => {
    expect(canTransitionToCancelled(BOOKED_CLEANING_STATUS_ID, 'Booked')).toBe(true)
    expect(canTransitionToCancelled(CONFIRMED_CLEANING_STATUS_ID, 'Confirmed')).toBe(true)
    expect(canTransitionToCancelled(IN_PROGRESS_CLEANING_STATUS_ID, 'In Progress')).toBe(true)
    expect(canTransitionToCancelled(DONE_CLEANING_STATUS_ID, 'Done')).toBe(false)
    expect(canTransitionToCancelled(CANCELLED_CLEANING_STATUS_ID, 'Cancelled')).toBe(false)
    expect(canTransitionToCancelled(null, null)).toBe(false)
  })
})
