import { useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate } from '@refinedev/core'
import { Create, useForm, useSelect } from '@refinedev/antd'
import { Col, Form, Input, Row, Select, message } from 'antd'
import { useNavigate } from 'react-router'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
import { saveClient } from '@/features/clients/api/saveClient'
import { supabase } from '@/shared/supabase'
import type { Client, Company } from '@/types/db'

interface FormValues {
  company_id: string
  name: string
  preferred_cleaner_ids?: string[]
}

export function ClientCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, form } = useForm<Client, HttpError, FormValues>({
    action: 'create',
  })
  const { selectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })
  const companyId = Form.useWatch('company_id', form)

  // The client and its preferred cleaners are saved together by save_client.
  async function onFinish(values: FormValues) {
    setSaving(true)
    try {
      await saveClient(supabase, {
        companyId: values.company_id,
        name: values.name,
        preferredCleanerIds: values.preferred_cleaner_ids ?? [],
      })
      await invalidate({ resource: 'clients', invalidates: ['list'] })
      void message.success('Client created')
      void navigate('/clients')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create saveButtonProps={{ ...saveButtonProps, loading: saving }}>
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: FormValues) => void onFinish(values)}
      >
        {/* Four columns from lg: Name and Company a quarter each, Preferred cleaners half (its tags need the room). */}
        <Row gutter={16}>
          <Col xs={24} lg={6}>
            <Form.Item
              label="Name"
              name="name"
              rules={[
                { required: true, whitespace: true, message: 'Name is required' },
                { max: 200, message: 'Keep it under 200 characters' },
              ]}
            >
              <Input placeholder="Client name" autoFocus />
            </Form.Item>
          </Col>
          <Col xs={24} lg={6}>
            <Form.Item
              label="Company"
              name="company_id"
              rules={[{ required: true, message: 'Choose the company this client books with' }]}
            >
              <Select
                {...selectProps}
                placeholder="Company"
                onChange={() => {
                  // The cleaners of the old company no longer apply: the choice starts again.
                  form.setFieldValue('preferred_cleaner_ids', [])
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} lg={12}>
            <Form.Item
              label="Preferred cleaners"
              name="preferred_cleaner_ids"
              extra="Only cleaners who work for the chosen company. They are marked in the cleaning job picker."
            >
              <PreferredCleanerSelect companyId={companyId} />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Create>
  )
}
