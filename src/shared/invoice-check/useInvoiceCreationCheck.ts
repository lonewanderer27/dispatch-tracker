import { App } from 'antd'
import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { ExistingInvoicesModalProps } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { supabase } from '@/shared/supabase'
import { isUuid, writeList } from '@/shared/url/urlParams'

export interface CheckInvoicesTarget {
  /** One or more cleaning job IDs to check for existing non-void invoices. */
  cleaningJobIds: string[]
  /** Destination URL when no existing invoice blocks creation or drafts are voided. */
  createUrl: string
  /** Optional builder to recompute `createUrl` when Sent/Paid jobs are excluded. */
  buildUrlForJobIds?: (remainingJobIds: string[]) => string
  /** Optional job labels keyed by cleaning job ID when checking multiple jobs. */
  jobLabels?: Record<string, string>
}

interface PendingMatch {
  invoices: ExistingJobInvoice[]
  cleaningJobIds: string[]
  createUrl: string
  buildUrlForJobIds?: (remainingJobIds: string[]) => string
  jobLabels?: Record<string, string>
}

function appendReplaceDraftsParams(
  url: string,
  drafts: readonly Pick<ExistingJobInvoice, 'id' | 'invoice_number'>[],
): string {
  const validIds = [...new Set(drafts.map((d) => d.id).filter(isUuid))]
  if (validIds.length === 0) return url
  const [pathname = url, search = ''] = url.split('?')
  const params = new URLSearchParams(search)
  writeList(params, 'replaceDrafts', validIds)
  const validNumbers = [
    ...new Set(drafts.map((d) => d.invoice_number.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', validNumbers)
  const query = params.toString()
  return query === '' ? pathname : `${pathname}?${query}`
}

/**
 * Reusable pre-creation check for one or multiple cleaning jobs.
 * Navigates directly to `createUrl` when no non-void invoice exists; otherwise opens
 * `ExistingInvoicesModal` via `modalProps`. When all matches are Drafts, proceeding appends
 * `replaceDrafts` to `createUrl` so saving voids them atomically; Sent/Paid matches block creation
 * or allow excluding the already-invoiced jobs when uninvoiced/Draft jobs remain.
 */
export function useInvoiceCreationCheck() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [checkingJobIds, setCheckingJobIds] = useState<string[]>([])
  const [pending, setPending] = useState<PendingMatch | null>(null)
  const inFlightRef = useRef(false)

  const checkAndProceed = useCallback(
    async (target: CheckInvoicesTarget) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      setCheckingJobIds(target.cleaningJobIds)
      try {
        const matches = await fetchInvoicesForCleaningJobs(supabase, target.cleaningJobIds)
        if (matches.length === 0) {
          void navigate(target.createUrl)
          return
        }
        setPending({
          invoices: matches,
          cleaningJobIds: target.cleaningJobIds,
          createUrl: target.createUrl,
          buildUrlForJobIds: target.buildUrlForJobIds,
          jobLabels: target.jobLabels,
        })
      } catch (error) {
        const text =
          error instanceof Error && error.message !== ''
            ? error.message
            : 'Could not check existing invoices'
        void message.error(text)
      } finally {
        inFlightRef.current = false
        setCheckingJobIds([])
      }
    },
    [message, navigate],
  )

  const onClose = useCallback(() => {
    setPending(null)
  }, [])

  const sentOrPaidJobIds = new Set(
    (pending?.invoices ?? [])
      .filter((invoice) => invoice.status_id !== DRAFT_STATUS_ID)
      .flatMap((invoice) => invoice.cleaning_job_ids),
  )
  const remainingJobIds = (pending?.cleaningJobIds ?? []).filter((id) => !sentOrPaidJobIds.has(id))
  const canProceed =
    pending?.invoices.every((invoice) => invoice.status_id === DRAFT_STATUS_ID) ?? false

  const onProceedAnyway = useCallback(() => {
    if (!pending?.invoices.every((invoice) => invoice.status_id === DRAFT_STATUS_ID)) {
      return
    }
    const url = appendReplaceDraftsParams(pending.createUrl, pending.invoices)
    setPending(null)
    void navigate(url)
  }, [navigate, pending])

  const onExcludeSentAndProceed = useCallback(() => {
    if (!pending?.buildUrlForJobIds) return
    const blocked = new Set(
      pending.invoices
        .filter((invoice) => invoice.status_id !== DRAFT_STATUS_ID)
        .flatMap((invoice) => invoice.cleaning_job_ids),
    )
    const nextJobIds = pending.cleaningJobIds.filter((id) => !blocked.has(id))
    if (nextJobIds.length === 0) return

    const nextCreateUrl = pending.buildUrlForJobIds(nextJobIds)
    const remainingDrafts = pending.invoices.filter(
      (invoice) =>
        invoice.status_id === DRAFT_STATUS_ID &&
        invoice.cleaning_job_ids.some((id) => nextJobIds.includes(id)),
    )

    if (remainingDrafts.length === 0) {
      setPending(null)
      void navigate(nextCreateUrl)
      return
    }

    setPending({
      ...pending,
      invoices: remainingDrafts,
      cleaningJobIds: nextJobIds,
      createUrl: nextCreateUrl,
    })
  }, [navigate, pending])

  const modalProps: ExistingInvoicesModalProps = {
    invoices: pending?.invoices ?? null,
    jobLabels: pending?.jobLabels,
    checkedJobCount: pending?.cleaningJobIds.length,
    remainingJobCount: pending?.buildUrlForJobIds ? remainingJobIds.length : 0,
    onClose,
    onProceedAnyway: canProceed ? onProceedAnyway : undefined,
    onExcludeSentAndProceed:
      pending?.buildUrlForJobIds && remainingJobIds.length > 0
        ? onExcludeSentAndProceed
        : undefined,
  }

  return {
    isChecking: checkingJobIds.length > 0,
    checkingJobIds,
    checkAndProceed,
    modalProps,
  }
}
