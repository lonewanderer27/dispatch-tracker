import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Divider,
  Flex,
  Form,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Typography,
  message,
} from 'antd'
import { useSearchParams } from 'react-router'
import { createClientProperty } from '@/features/clients/api/createClientProperty'
import { deleteClientProperty } from '@/features/clients/api/deleteClientProperty'
import { updateClientProperty } from '@/features/clients/api/updateClientProperty'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { CLIENT_PROPERTIES_KEY } from '@/features/clients/utils/clientPropertyKeys'
import { toFormValues, toPropertyInput } from '@/features/clients/utils/propertyInput'
import {
  NEW_PROPERTY_PARAM,
  PROPERTY_PARAM,
  resolveSelection,
} from '@/features/clients/utils/resolveSelection'
import { PropertyFields } from '@/shared/property/PropertyFields'
import { hasPropertyChanges, type PropertyValues } from '@/shared/property/propertyForm'
import { supabase } from '@/shared/supabase'

// The whole form is the property, so its values sit at the root. A stable array: the fields watch it.
const WHOLE_FORM: (string | number)[] = []
const NO_VALUES: PropertyValues = {}

interface Props {
  clientId: string
}

/**
 * The properties of one client on the Edit Client page: a dropdown, the property fields for the chosen
 * property, and Add, Update and Delete. The chosen property is kept in the URL (`?property=<id>`, or
 * `?property=new` while adding). With no param the first property is chosen.
 */
export function ClientPropertiesSection({ clientId }: Props) {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<PropertyValues>()
  const [busy, setBusy] = useState(false)
  const clientIds = useMemo(() => [clientId], [clientId])
  const { properties, isLoaded, error } = useClientProperties(clientIds)

  const selection = resolveSelection(searchParams.get(PROPERTY_PARAM), properties)
  const savedProperty = selection.mode === 'edit' ? selection.property : undefined
  const selectionKey = savedProperty ? savedProperty.id : selection.mode
  const initial = useMemo(
    () => (savedProperty ? toFormValues(savedProperty) : NO_VALUES),
    [savedProperty],
  )

  // Only a change of the chosen property resets the form. A refetch of the same property must not
  // wipe what the user has typed.
  useEffect(() => {
    if (!isLoaded || selection.mode === 'empty') return
    form.resetFields()
    form.setFieldsValue(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, selectionKey, form])

  const values = Form.useWatch(WHOLE_FORM, form) as PropertyValues | undefined
  const dirty = selection.mode !== 'empty' && hasPropertyChanges(initial, values)

  function setParam(value: string | null) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value === null) next.delete(PROPERTY_PARAM)
      else next.set(PROPERTY_PARAM, value)
      return next
    })
  }

  // Never drop typed changes silently.
  function confirmDiscard(proceed: () => void) {
    if (!dirty) {
      proceed()
      return
    }
    Modal.confirm({
      title: 'Discard your changes?',
      content: 'What you typed for this property has not been updated yet.',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: proceed,
    })
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: [CLIENT_PROPERTIES_KEY] })
  }

  async function onFinish(formValues: PropertyValues) {
    setBusy(true)
    try {
      const input = toPropertyInput(formValues)
      if (selection.mode === 'add') {
        const newId = await createClientProperty(supabase, clientId, input)
        await refresh()
        void message.success('Property added')
        setParam(newId)
      } else if (selection.mode === 'edit') {
        await updateClientProperty(supabase, selection.property.id, input)
        await refresh()
        void message.success('Property updated')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'The change failed')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (selection.mode !== 'edit') return
    setBusy(true)
    try {
      await deleteClientProperty(supabase, selection.property.id)
      await refresh()
      void message.success('Property deleted')
      setParam(null)
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <Divider />
      <Typography.Title level={4}>Properties</Typography.Title>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Form
        form={form}
        layout="vertical"
        onFinish={(formValues: PropertyValues) => void onFinish(formValues)}
      >
        {!isLoaded && !error ? <Spin /> : null}
        {isLoaded ? (
          <>
            <Flex gap={8} align="end" wrap style={{ marginBottom: 16 }}>
              <Flex vertical gap={4} style={{ flex: 1, minWidth: 240 }}>
                <label htmlFor="client-property-select">Property</label>
                <Select
                  id="client-property-select"
                  value={savedProperty?.id}
                  placeholder={
                    selection.mode === 'add' ? 'Adding a new property' : 'Choose a property'
                  }
                  disabled={properties.length === 0}
                  options={properties.map((property) => ({
                    value: property.id,
                    label: property.summary_address,
                  }))}
                  onChange={(id: string) => {
                    confirmDiscard(() => {
                      setParam(id)
                    })
                  }}
                />
              </Flex>
              <Button
                icon={<PlusOutlined aria-hidden />}
                disabled={selection.mode === 'add'}
                onClick={() => {
                  confirmDiscard(() => {
                    setParam(NEW_PROPERTY_PARAM)
                  })
                }}
              >
                Add property
              </Button>
              {selection.mode === 'edit' ? (
                <Popconfirm
                  title={`Delete ${selection.property.summary_address}?`}
                  description="This cannot be undone."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  cancelText="Cancel"
                  onConfirm={() => void onDelete()}
                >
                  <Button danger icon={<DeleteOutlined aria-hidden />} loading={busy}>
                    Delete property
                  </Button>
                </Popconfirm>
              ) : null}
            </Flex>
            {selection.mode === 'empty' ? (
              <Typography.Paragraph type="secondary">
                This client has no properties yet.
              </Typography.Paragraph>
            ) : (
              <>
                <Row gutter={16}>
                  <PropertyFields namePath={WHOLE_FORM} requireSqft={false} fourAcross />
                </Row>
                <Flex gap={8}>
                  {selection.mode === 'add' ? (
                    <>
                      <Button type="primary" htmlType="submit" loading={busy}>
                        Create property
                      </Button>
                      <Button
                        onClick={() => {
                          confirmDiscard(() => {
                            setParam(null)
                          })
                        }}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button type="primary" htmlType="submit" loading={busy} disabled={!dirty}>
                      Update
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </>
        ) : null}
      </Form>
    </section>
  )
}
