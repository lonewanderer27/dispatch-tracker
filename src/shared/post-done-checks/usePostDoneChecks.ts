import { useCan } from '@refinedev/core'
import { App } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { buildCreateInvoiceUrlFromJobs } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { PostDoneChecksModalProps } from '@/shared/post-done-checks/PostDoneChecksModal'
import {
  resolvePostDoneSteps,
  type PostDoneCheckOptions,
  type PostDoneCheckState,
} from '@/shared/post-done-checks/postDoneTypes'
import { supabase } from '@/shared/supabase'

/**
 * Reusable post-Done check pipeline for cleaning jobs:
 * 1. Invoice generation prompt (skipped if user lacks `invoices:create` or a Sent/Paid invoice exists).
 * 2. Recurring next-clean scheduling prompt (skipped if non-recurring, already scheduled, or outside
 *    `effective_period`).
 */
export function usePostDoneChecks(timeZone: string) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const jobPrefillOptions = useJobInvoicePrefillOptions()

  const [pendingState, setPendingState] = useState<PostDoneCheckState | null>(null)
  const callbacksRef = useRef<PostDoneCheckOptions>({})
  const inFlightRef = useRef(false)

  const closeAndFinish = useCallback(() => {
    setPendingState(null)
    const onComplete = callbacksRef.current.onComplete
    callbacksRef.current = {}
    onComplete?.()
  }, [])

  const closeForNavigate = useCallback(() => {
    setPendingState(null)
    const onNavigate = callbacksRef.current.onNavigate
    callbacksRef.current = {}
    onNavigate?.()
  }, [])

  const onNavigateToInvoice = useCallback(
    (url: string) => {
      closeForNavigate()
      void navigate(url)
    },
    [closeForNavigate, navigate],
  )

  const runPostDoneChecks = useCallback(
    async (cleaningJobId: string, options: PostDoneCheckOptions = {}) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const allowInvoice = canCreateInvoice?.can === true
        const [job, existingInvoices] = await Promise.all([
          fetchPostDoneJobContext(supabase, cleaningJobId),
          allowInvoice
            ? fetchInvoicesForCleaningJobs(supabase, [cleaningJobId])
            : Promise.resolve([]),
        ])

        const steps = resolvePostDoneSteps({
          canCreateInvoice: allowInvoice,
          job,
          existingInvoices,
          timeZone,
        })

        if (steps.length > 0) {
          callbacksRef.current = options
          setPendingState({ job, existingInvoices, steps })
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
    [canCreateInvoice, message, timeZone],
  )

  const invoiceUrl = useMemo(
    () =>
      pendingState
        ? buildCreateInvoiceUrlFromJobs([pendingState.job], { ...jobPrefillOptions, timeZone })
        : null,
    [jobPrefillOptions, pendingState, timeZone],
  )

  const modalProps: PostDoneChecksModalProps = {
    state: pendingState,
    timeZone,
    canSchedule: canCreateJob?.can === true,
    invoiceUrl,
    onDismiss: closeAndFinish,
    onNavigateToInvoice,
    onEditNextJobNavigate: closeForNavigate,
  }

  return { runPostDoneChecks, modalProps }
}
