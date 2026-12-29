import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'

export interface JobStatusLike {
  cleaning_status_id?: string | null
  status_id?: string | null
  status_name?: string | null
}

/** True when the cleaning job is in the terminal Cancelled status. */
export function isJobCancelled(job: JobStatusLike | null | undefined): boolean {
  if (!job) return false
  return (
    job.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID ||
    job.status_id === CANCELLED_CLEANING_STATUS_ID ||
    job.status_name === 'Cancelled'
  )
}

/** True when a job in the given current status may transition to Cancelled (Booked, Confirmed, or In Progress). */
export function canTransitionToCancelled(
  currentStatusId: string | null | undefined,
  currentStatusName?: string | null,
): boolean {
  if (
    currentStatusId === BOOKED_CLEANING_STATUS_ID ||
    currentStatusId === CONFIRMED_CLEANING_STATUS_ID ||
    currentStatusId === IN_PROGRESS_CLEANING_STATUS_ID
  ) {
    return true
  }
  return (
    currentStatusName === 'Booked' ||
    currentStatusName === 'Confirmed' ||
    currentStatusName === 'In Progress'
  )
}

/** True when `cleaning_jobs.hours` may still be edited directly (Booked or Confirmed only). */
export function isHoursEditableStatus(
  statusId: string | null | undefined,
  statusName?: string | null,
): boolean {
  if (statusId === BOOKED_CLEANING_STATUS_ID || statusId === CONFIRMED_CLEANING_STATUS_ID) {
    return true
  }
  return statusName === 'Booked' || statusName === 'Confirmed'
}

/** True when a job is currently In Progress and eligible for hour extensions. */
export function isJobInProgress(job: JobStatusLike | null | undefined): boolean {
  if (!job) return false
  return (
    job.cleaning_status_id === IN_PROGRESS_CLEANING_STATUS_ID ||
    job.status_id === IN_PROGRESS_CLEANING_STATUS_ID ||
    job.status_name === 'In Progress'
  )
}
