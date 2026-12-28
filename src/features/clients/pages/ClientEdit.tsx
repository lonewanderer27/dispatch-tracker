import { useEffect, useRef, useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { Edit, useForm, useSelect } from '@refinedev/antd'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { Col, Form, Input, Row, Select, Typography, message } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { saveClient } from '@/features/clients/api/saveClient'
import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
import { useClientPreferredCleanerIds } from '@/features/clients/hooks/useClientPreferredCleanerIds'
import { clientListKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Client, Company } from '@/types/db'

/** The form values: the client's columns plus the chosen preferred cleaners. */
interface ClientFormValues {
  company_id: string
  name: string
  preferred_cleaner_ids?: string[]
}

export function ClientEdit() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const { timeZone } = usePreferredTimeZone()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, form } = useForm<Client, HttpError, ClientFormValues>({
    action: 'edit',
  })
  const { selectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const companyId = Form.useWatch('company_id', form)

  // The links as saved. Filled into the form once, when they have loaded. Save waits for that: a
  // save before then would send an empty set and remove the saved links.
  const {
    ids: savedIds,
    cleaners: savedCleaners,
    isLoaded: savedLoaded,
  } = useClientPreferredCleanerIds(id)
  const filled = useRef(false)
  useEffect(() => {
    if (!savedLoaded || filled.current) return
    filled.current = true
    form.setFieldValue('preferred_cleaner_ids', savedIds)
  }, [savedLoaded, savedIds, form])

  const isLoading = query?.isLoading ?? false

  // The client and its preferred cleaners are saved together by save_client.
  async function onFinish(values: ClientFormValues) {
    if (id === undefined) return
    setSaving(true)
    try {
      await saveClient(supabase, {
        id,
        companyId: values.company_id,
        name: values.name,
        preferredCleanerIds: values.preferred_cleaner_ids ?? [],
      })
      await invalidate({ resource: 'clients', invalidates: ['list'] })
      await queryClient.invalidateQueries({ queryKey: clientListKey })
      void message.success('Client saved')
      void navigate('/clients')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !savedLoaded }}
      isLoading={isLoading}
    >
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: ClientFormValues) => void onFinish(values)}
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
              <Input />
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
              <PreferredCleanerSelect companyId={companyId} keptCleaners={savedCleaners} />
            </Form.Item>
          </Col>
        </Row>
        {query?.data?.data.created_at ? (
          <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
            Created{' '}
            <span title={formatSchedule(query.data.data.created_at, timeZone)}>
              {formatDate(query.data.data.created_at, timeZone)}
            </span>
          </Typography.Text>
        ) : null}
      </Form>
      {id ? <ClientContactsSection clientId={id} /> : null}
      {id ? <ClientPropertiesSection clientId={id} /> : null}
    </Edit>
  )
}
