import { useState } from 'react'
import { useInvalidate, useOne } from '@refinedev/core'
import { Edit, useSelect } from '@refinedev/antd'
import { App, Form, Input, Select } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import { supabase } from '@/shared/supabase'
import type { Cleaner, Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
}

// The cleaner with the ids of the companies they are linked to.
type CleanerWithLinks = Cleaner & { company_cleaners: { company_id: string }[] }

export function CleanerEdit() {
  const { id = '' } = useParams<{ id: string }>()
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { result: cleaner, query } = useOne<CleanerWithLinks>({
    resource: 'cleaners',
    id,
    meta: { select: '*, company_cleaners(company_id)' },
  })
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await updateCleanerWithCompanies(supabase, {
        id,
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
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
    <Edit
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
      isLoading={query.isLoading}
    >
      {cleaner && (
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            first_name: cleaner.first_name,
            middle_name: cleaner.middle_name,
            last_name: cleaner.last_name,
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
          }}
          onFinish={(values) => {
            void save(values)
          }}
        >
          <Form.Item
            label="First name"
            name="first_name"
            rules={[
              { required: true, whitespace: true, message: 'First name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label="Middle name"
            name="middle_name"
            normalize={(value: string | undefined) => (value?.trim() ? value.trim() : null)}
            rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
          >
            <Input placeholder="Optional" />
          </Form.Item>
          <Form.Item
            label="Last name"
            name="last_name"
            rules={[
              { required: true, whitespace: true, message: 'Last name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item label="Companies" name="company_ids">
            <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
          </Form.Item>
        </Form>
      )}
    </Edit>
  )
}
