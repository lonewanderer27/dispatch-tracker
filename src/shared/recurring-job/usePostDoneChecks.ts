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
