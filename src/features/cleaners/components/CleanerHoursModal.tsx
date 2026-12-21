import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { App, Flex, Form, Modal, Typography, theme } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { setCleanerHours } from '@/features/cleaners/api/setCleanerHours'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CleanerHoursPeriods } from '@/features/cleaners/components/CleanerHoursPeriods'
import {
  findCurrentHours,
  formatEffectivePeriod,
  formatHoursLabel,
} from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import type { CleanerListRow } from '@/types/db'

interface FormValues {
  hours: number
  effective_from: Dayjs
  effective_to?: Dayjs | null
}

interface Props {
  cleaner: Pick<
    CleanerListRow,
    'id' | 'first_name' | 'middle_name' | 'last_name' | 'cleaners_hours'
  >
  todayIso: string
  onClose: () => void
}

/**
 * Prompts the user to change a cleaner's allotted capacity hours and choose the effective date
 * range (inclusive start, optional inclusive end for temporary overrides). Mounted only while open.
 */
export function CleanerHoursModal({ cleaner, todayIso, onClose }: Props) {
  const { message } = App.useApp()
  const invalidate = useInvalidate()
  const { token } = theme.useToken()
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)

  const cleanerName = [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
    .filter(Boolean)
    .join(' ')
  const current = findCurrentHours(cleaner.cleaners_hours, todayIso)

  const onFinish = async (values: FormValues) => {
    setSaving(true)
    try {
      await setCleanerHours(supabase, {
        cleanerId: cleaner.id,
        hours: values.hours,
        effectiveFrom: values.effective_from.format('YYYY-MM-DD'),
        effectiveTo: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void message.success(`Updated capacity hours for ${cleanerName}`)
      onClose()
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      width={460}
      title={
        <Flex vertical>
          <span>Capacity hours</span>
          <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>
            {cleanerName}
          </Typography.Text>
        </Flex>
      }
      okText="Save hours"
      confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Flex
        align="center"
        justify="space-between"
        gap={12}
        style={{
          marginBottom: 16,
          padding: '10px 12px',
          borderRadius: 8,
          background: token.colorFillAlter,
        }}
      >
        <Flex vertical gap={2}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Current capacity
          </Typography.Text>
          <Typography.Text strong style={{ fontSize: 20, lineHeight: 1.2 }}>
            {current ? formatHoursLabel(current.hours) : 'Not set'}
          </Typography.Text>
        </Flex>
        {current && (
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12, textAlign: 'right', maxWidth: '55%' }}
          >
            {formatEffectivePeriod(current.effective_period)}
          </Typography.Text>
        )}
      </Flex>

      <CleanerHoursPeriods periods={cleaner.cleaners_hours} todayIso={todayIso} />

      <Form<FormValues>
        form={form}
        layout="vertical"
        initialValues={{
          hours: current?.hours,
          effective_from: dayjs(todayIso),
          effective_to: null,
        }}
        onFinish={(values) => {
          void onFinish(values)
        }}
      >
        <CapacityHoursFields required />
      </Form>
    </Modal>
  )
}
