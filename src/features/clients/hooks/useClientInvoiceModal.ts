import { useCan } from '@refinedev/core'
import { App } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { fetchDoneJobsForClient } from '@/features/clients/api/fetchDoneJobsForClient'
import type { ClientDoneJobsModalProps } from '@/features/clients/components/ClientDoneJobsModal'
import type { ExistingInvoicesModalProps } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import {
  buildCreateInvoiceUrlForClient,
  buildCreateInvoiceUrlFromJobs,
  buildInvoiceJobLabels,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export interface ClientInvoiceTarget {
  id: string
  name: string
  company_id: string
}

/**
 * Shared "Create invoice" flow for a client (used by ClientList and ClientShow): checks for Done
 * jobs, opens ClientDoneJobsModal to pick which jobs to bill (or create a blank invoice), and
 * runs the existing-invoice duplicate check before navigating to `/invoices/create`.
 */
export function useClientInvoiceModal(): {
  canCreateInvoice: boolean
  invoicingClientId: string | null
  isBusy: boolean
  startForClient: (client: ClientInvoiceTarget) => Promise<void>
  doneJobsModalProps: ClientDoneJobsModalProps
  existingInvoicesModalProps: ExistingInvoicesModalProps
} {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const [invoicingClientId, setInvoicingClientId] = useState<string | null>(null)
  const [pickerState, setPickerState] = useState<{
    client: ClientInvoiceTarget
    jobs: InvoiceJobPrefillSource[]
    existingInvoices: ExistingJobInvoice[]
  } | null>(null)

  const startForClient = async (client: ClientInvoiceTarget) => {
    if (invoicingClientId !== null || invoiceCheck.isChecking) return
    setInvoicingClientId(client.id)
    try {
      const doneJobs = await fetchDoneJobsForClient(supabase, client.id, client.company_id)
      if (doneJobs.length === 0) {
        void navigate(
          buildCreateInvoiceUrlForClient(client.id, client.company_id, jobPrefillOptions),
        )
        return
      }
      const existingInvoices = await fetchInvoicesForCleaningJobs(
        supabase,
        doneJobs.map((job) => job.id),
      )
      setPickerState({ client, jobs: doneJobs, existingInvoices })
    } catch (err) {
      const text =
        err instanceof Error && err.message !== ''
          ? err.message
          : 'Could not load cleaning jobs for client'
      void message.error(text)
    } finally {
      setInvoicingClientId(null)
    }
  }

  const doneJobsModalProps: ClientDoneJobsModalProps = {
    open: pickerState !== null,
    clientName: pickerState?.client.name ?? '',
    jobs: pickerState?.jobs ?? [],
    existingInvoices: pickerState?.existingInvoices ?? [],
    timeZone,
    onClose: () => {
      setPickerState(null)
    },
    onCreateBlank: () => {
      if (!pickerState) return
      const url = buildCreateInvoiceUrlForClient(
        pickerState.client.id,
        pickerState.client.company_id,
        jobPrefillOptions,
      )
      setPickerState(null)
      void navigate(url)
    },
    onCreateForJobs: (selectedJobs) => {
      setPickerState(null)
      const selectedIds = selectedJobs.map((job) => job.id)
      const opts = { ...jobPrefillOptions, timeZone }
      void invoiceCheck.checkAndProceed({
        cleaningJobIds: selectedIds,
        createUrl: buildCreateInvoiceUrlFromJobs(selectedJobs, opts),
        buildUrlForJobIds: (ids) =>
          buildCreateInvoiceUrlFromJobs(
            selectedJobs.filter((job) => ids.includes(job.id)),
            opts,
          ),
        jobLabels: buildInvoiceJobLabels(selectedJobs, timeZone),
      })
    },
  }

  return {
    canCreateInvoice: canCreateInvoice?.can === true,
    invoicingClientId,
    isBusy: invoicingClientId !== null || invoiceCheck.isChecking,
    startForClient,
    doneJobsModalProps,
    existingInvoicesModalProps: invoiceCheck.modalProps,
  }
}
