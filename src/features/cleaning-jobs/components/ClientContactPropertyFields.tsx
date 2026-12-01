import { EnvironmentOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import type { CrudFilters } from '@refinedev/core'
import {
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Tooltip,
  Typography,
  type FormInstance,
} from 'antd'
import { useState } from 'react'
import {
  contactLabel,
  FIELD_COL,
  newPropertyMapUrl,
  propertyLabel,
  splitClientSearch,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import { useInfiniteSelect } from '@/features/cleaning-jobs/useInfiniteSelect'
import type { Client, Contact, Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
  /** The chosen company. When set, only that company's clients are listed. */
  companyId: string | undefined
}

function clientLabel(client: Client): string {
  return client.name
}

function clientSearch(text: string): CrudFilters {
  return text ? [{ field: 'name', operator: 'contains', value: text }] : []
}

// The label is built from two columns, so Refine has no single field to search. Match either name.
function contactSearch(text: string): CrudFilters {
  return text
    ? [
        {
          operator: 'or',
          value: [
            { field: 'first_name', operator: 'contains', value: text },
            { field: 'last_name', operator: 'contains', value: text },
          ],
        },
      ]
    : []
}

function propertySearch(text: string): CrudFilters {
  return text ? [{ field: 'address_line_1', operator: 'contains', value: text }] : []
}

/**
 * Client, Contact and Property. Contact and Property are disabled until a client is chosen, and
 * then list only that client's records. Each list loads more records as the user scrolls.
 *
 * When the Client search finds nothing, it offers "Enroll new client". That switches to new-client
 * mode (`new_client` is set): the Client field becomes the first and last name, Contact becomes a
 * contact number, and Property becomes typed-in property details. T3C-F48 saves the names as both
 * the client's name and the contact's.
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const contactId = Form.useWatch('contact_id', form)
  const propertyId = Form.useWatch('property_id', form)
  // preserve: a new client's fields are not mounted yet when enroll sets them, so read the whole store.
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newProperty = Form.useWatch('new_property', { form, preserve: true })
  const isNewClient = newClient !== undefined
  // What is typed in the Client search, so "not found" can offer to enroll it.
  const [clientSearchText, setClientSearchText] = useState('')
  const searchedName = clientSearchText.trim()

  const { selectProps: clientSelectProps } = useInfiniteSelect<Client>({
    resource: 'clients',
    permanentFilters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    sorters: [{ field: 'name', order: 'asc' }],
    label: clientLabel,
    searchFilters: clientSearch,
    selectedId: clientId,
    enabled: true,
  })
  const { selectProps: contactSelectProps } = useInfiniteSelect<Contact>({
    resource: 'contacts',
    permanentFilters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    sorters: [{ field: 'last_name', order: 'asc' }],
    label: contactLabel,
    searchFilters: contactSearch,
    selectedId: contactId,
    enabled: Boolean(clientId),
  })
  const { selectProps: propertySelectProps } = useInfiniteSelect<Tables<'properties'>>({
    resource: 'properties',
    permanentFilters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    label: propertyLabel,
    searchFilters: propertySearch,
    selectedId: propertyId,
    enabled: Boolean(clientId),
  })
  const { selectProps: propertyTypeSelectProps } = useSelect<Tables<'property_types'>>({
    resource: 'property_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })

  const mapUrl = newPropertyMapUrl(newProperty)

  const enroll = () => {
    // setFieldsValue does not call onValuesChange, so the typed name is not cleared again.
    form.setFieldsValue({
      new_client: splitClientSearch(searchedName),
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
    })
    setClientSearchText('')
    clientSelectProps.onSearch('')
  }

  const leaveNewClient = () => {
    form.setFieldsValue({ new_client: undefined, new_contact: undefined, new_property: undefined })
  }

  if (isNewClient) {
    return (
      <>
        <Col span={24}>
          <Space>
            <Typography.Text strong>New client</Typography.Text>
            <Button type="link" onClick={leaveNewClient}>
              Choose an existing client instead
            </Button>
          </Space>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="First name"
            name={['new_client', 'first_name']}
            rules={[
              { required: true, whitespace: true, message: 'First name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Last name"
            name={['new_client', 'last_name']}
            rules={[
              { required: true, whitespace: true, message: 'Last name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Contact number"
            name={['new_contact', 'contact_no']}
            rules={[
              { required: true, whitespace: true, message: 'Contact number is required' },
              { max: 50, message: 'Keep it under 50 characters' },
            ]}
          >
            <Input inputMode="tel" />
          </Form.Item>
        </Col>

        <Col span={24}>
          <Typography.Text strong>Property details</Typography.Text>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Property type"
            name={['new_property', 'property_type_id']}
            rules={[{ required: true, message: 'Choose the property type' }]}
          >
            <Select {...propertyTypeSelectProps} placeholder="Property type" />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Square feet"
            name={['new_property', 'sqft']}
            rules={[{ required: true, type: 'number', min: 0, message: 'Enter the square feet' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Address line 1"
            name={['new_property', 'address_line_1']}
            rules={[
              { required: true, whitespace: true, message: 'Address line 1 is required' },
              { max: 200, message: 'Keep it under 200 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Address line 2"
            name={['new_property', 'address_line_2']}
            rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
          >
            <Input placeholder="Optional" />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="City"
            name={['new_property', 'city']}
            rules={[
              { required: true, whitespace: true, message: 'City is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Province / state"
            name={['new_property', 'province_state']}
            rules={[
              { required: true, whitespace: true, message: 'Province or state is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Postal code"
            name={['new_property', 'postal_code']}
            rules={[
              { required: true, whitespace: true, message: 'Postal code is required' },
              { max: 20, message: 'Keep it under 20 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Country code"
            name={['new_property', 'country_code']}
            normalize={(value: string | undefined) => value?.toUpperCase()}
            extra="Two letters, for example CA."
            rules={[
              { required: true, message: 'Country code is required' },
              { pattern: /^[A-Z]{2}$/, message: 'Use the 2 letter country code, for example CA' },
            ]}
          >
            <Input maxLength={2} />
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item>
            <Tooltip title={mapUrl ? undefined : 'Fill in the address to preview'}>
              {/* A disabled button swallows hover, so the tooltip sits on a wrapper. */}
              <span>
                <Button
                  icon={<EnvironmentOutlined />}
                  disabled={!mapUrl}
                  onClick={() => {
                    if (mapUrl) window.open(mapUrl, '_blank', 'noopener,noreferrer')
                  }}
                >
                  Preview in Google Maps
                </Button>
              </span>
            </Tooltip>
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item
            label="Parking instructions"
            name={['new_property', 'parking_instructions']}
            rules={[{ max: 1000, message: 'Keep it under 1000 characters' }]}
          >
            <Input.TextArea rows={2} placeholder="Optional" />
          </Form.Item>
        </Col>
      </>
    )
  }

  return (
    <>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Client"
          name="client_id"
          rules={[{ required: true, message: 'Choose a client' }]}
        >
          <Select
            {...clientSelectProps}
            allowClear
            placeholder="Search client by name"
            onSearch={(value) => {
              setClientSearchText(value)
              clientSelectProps.onSearch(value)
            }}
            onOpenChange={(open) => {
              if (!open) setClientSearchText('')
              clientSelectProps.onOpenChange(open)
            }}
            notFoundContent={
              searchedName ? (
                <Button
                  type="link"
                  // Keep focus in the search box, or the Select closes before the click lands.
                  onMouseDown={(event) => {
                    event.preventDefault()
                  }}
                  onClick={enroll}
                >
                  {`Enroll new client "${searchedName}"`}
                </Button>
              ) : undefined
            }
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Contact"
          name="contact_id"
          rules={[{ required: true, message: 'Choose a contact' }]}
        >
          <Select
            {...contactSelectProps}
            allowClear
            disabled={!clientId}
            placeholder={clientId ? 'Search contact' : 'Choose a client first'}
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Property"
          name="property_id"
          rules={[{ required: true, message: 'Choose a property' }]}
        >
          <Select
            {...propertySelectProps}
            allowClear
            disabled={!clientId}
            placeholder={clientId ? 'Search property' : 'Choose a client first'}
          />
        </Form.Item>
      </Col>
    </>
  )
}
