import { useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate } from '@refinedev/core'
import { Create, useForm, useSelect } from '@refinedev/antd'
import { useQueryClient } from '@tanstack/react-query'
import { Checkbox, Col, Form, Input, Row, Select, message } from 'antd'
import { useNavigate } from 'react-router'
import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
import { createClientProperty } from '@/features/clients/api/createClientProperty'
import { saveClient } from '@/features/clients/api/saveClient'
import { CLIENT_PROPERTIES_KEY } from '@/features/clients/utils/clientPropertyKeys'
import { toPropertyInput } from '@/features/clients/utils/propertyInput'
import { PropertyFields } from '@/shared/property/PropertyFields'
import type { PropertyValues } from '@/shared/property/propertyForm'
import { supabase } from '@/shared/supabase'
import type { Client, Company } from '@/types/db'

interface FormValues {
  company_id: string
  name: string
  preferred_cleaner_ids?: string[]
  /** Read only when "Add a property now" is ticked. */
  new_property?: PropertyValues
}

// A stable array: the property fields watch this path.
const NEW_PROPERTY_PATH: (string | number)[] = ['new_property']

export function ClientCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [withProperty, setWithProperty] = useState(false)
  const { formProps, saveButtonProps, form } = useForm<Client, HttpError, FormValues>({
    action: 'create',
  })
  const { selectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })
  const companyId = Form.useWatch('company_id', form)

  // The client and its preferred cleaners are saved together by save_client. A property, when one is
  // added, is created next, because it needs the new client's id.
  async function onFinish(values: FormValues) {
    setSaving(true)
    try {
      const clientId = await saveClient(supabase, {
        companyId: values.company_id,
        name: values.name,
        preferredCleanerIds: values.preferred_cleaner_ids ?? [],
      })
      await invalidate({ resource: 'clients', invalidates: ['list'] })
      if (withProperty && values.new_property) {
        try {
          await createClientProperty(supabase, clientId, toPropertyInput(values.new_property))
          await queryClient.invalidateQueries({ queryKey: [CLIENT_PROPERTIES_KEY] })
        } catch (err) {
          // The client is saved already. Send the user to it, so the property can be fixed there.
          const reason = err instanceof Error ? err.message : 'the property could not be saved'
          void message.error(`Client saved, but the property was not: ${reason}`)
          void navigate(`/clients/edit/${clientId}`)
          return
        }
      }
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
        <Checkbox
          checked={withProperty}
          onChange={(event) => {
            setWithProperty(event.target.checked)
          }}
          style={{ marginBottom: 16 }}
        >
          Add a property now
        </Checkbox>
        {withProperty ? (
          <Row gutter={16}>
            <PropertyFields namePath={NEW_PROPERTY_PATH} requireSqft={false} fourAcross />
          </Row>
        ) : null}
      </Form>
    </Create>
  )
}
