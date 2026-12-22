import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, App, Form, Modal } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { saveJobRecurringSettings } from '@/features/cleaning-jobs/api/saveJobRecurringSettings'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import type { EmbeddedRecurringJob } from '@/features/cleaning-jobs/utils/editJobForm'
import { parseDateRange } from '@/shared/date-range/dateRange'
import { supabase } from '@/shared/supabase'

interface FormValues {
  recurring_type_id?: string | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

interface Props {
  jobId: string
  currentRecurring: EmbeddedRecurringJob | null
  onClose: () => void
}

const MODAL_FIELD_COL = { span: 24 } as const

/**
 * Modal for setting, changing, or clearing a cleaning job's recurring cadence and effective period
 * directly from the View Cleaning Job screen (including Done jobs). Mounted only while open.
 */
export function EditJobRecurringModal({ jobId, currentRecurring, onClose }: Props) {
  const { message } = App.useApp()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const parsedRange = currentRecurring?.effective_period
    ? parseDateRange(currentRecurring.effective_period)
    : null

  const onFinish = async (values: FormValues) => {
    setErrorMessage(null)
    if (values.effective_from && !values.effective_from.isValid()) {
      setErrorMessage('Enter a valid start date')
      return
    }
    if (values.effective_to && !values.effective_to.isValid()) {
      setErrorMessage('Enter a valid end date')
      return
    }
    setSaving(true)
    try {
      await saveJobRecurringSettings(supabase, {
        jobId,
        recurringTypeId: values.recurring_type_id ?? null,
        effectiveFrom: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
        effectiveTo: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
      })
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Recurring settings saved')
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save recurring settings'
      setErrorMessage(msg)
      void message.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      width={440}
      title="Recurring settings"
      okText="Save"
      confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Form<FormValues>
        form={form}
        layout="vertical"
        initialValues={{
          recurring_type_id: currentRecurring?.recurring_type_id ?? undefined,
          effective_from: parsedRange?.startInclusive
            ? dayjs(parsedRange.startInclusive)
            : undefined,
          effective_to: parsedRange?.endInclusive ? dayjs(parsedRange.endInclusive) : undefined,
        }}
        onValuesChange={(changed: Partial<FormValues>) => {
          setErrorMessage(null)
          if ('recurring_type_id' in changed && !changed.recurring_type_id) {
            form.setFieldsValue({ effective_from: undefined, effective_to: undefined })
          }
        }}
        onFinish={(values) => {
          void onFinish(values)
        }}
      >
        {errorMessage ? (
          <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errorMessage} />
        ) : null}
        <JobRecurringFields colProps={MODAL_FIELD_COL} />
      </Form>
    </Modal>
  )
}
