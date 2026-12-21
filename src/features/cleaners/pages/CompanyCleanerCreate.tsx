import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Form, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  cleaner_id: string
  company_ids: string[]
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export function CompanyCleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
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
  const { selectProps: companySelectProps } = useSelect<Company>({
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
          effective_from: dayjs(todayInTimeZone(timeZone)),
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
        <Form.Item
          label="Companies"
          name="company_ids"
          rules={[{ required: true, message: 'Choose at least one company' }]}
        >
          <Select {...companySelectProps} mode="multiple" placeholder="Companies" />
        </Form.Item>
        <CapacityHoursFields required={false} hoursLabel="Capacity hours" />
      </Form>
    </Create>
  )
}
