import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Form, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { buildCompanyStartedAtPayload } from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  cleaner_id: string
  company_ids: string[]
  company_started_at?: Record<string, Dayjs | null>
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export function CompanyCleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { selectProps: cleanerSelectProps } = useSelect<Cleaner>({
    resource: 'cleaners',
    optionLabel: (cleaner) => `${cleaner.first_name} ${cleaner.last_name}`,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'middle_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: companySelectProps, query: companyQuery } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await linkCleanerCompanies(supabase, {
        cleanerId: values.cleaner_id,
        companyIds: values.company_ids,
        companyStartedAt: buildCompanyStartedAtPayload({
          companyIds: values.company_ids,
          pickedDates: values.company_started_at,
          timeZone,
        }),
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create
      resource="cleaners"
      title="Add companies"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          effective_from: dayjs(todayIso),
          effective_to: null,
        }}
        onFinish={(values) => {
          void save(values)
        }}
      >
        <Form.Item
          label="Cleaner"
          name="cleaner_id"
          rules={[{ required: true, message: 'Choose the cleaner' }]}
        >
          <Select {...cleanerSelectProps} placeholder="Cleaner" />
        </Form.Item>
        <CompanyLinksFields
          companySelectProps={companySelectProps}
          companies={companyQuery.data?.data}
          todayIso={todayIso}
          required
        />
        <CapacityHoursFields required={false} hoursLabel="Capacity hours" />
      </Form>
    </Create>
  )
}
