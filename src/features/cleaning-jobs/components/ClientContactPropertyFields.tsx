import { EnvironmentOutlined, PlusOutlined, SwapOutlined } from '@ant-design/icons'
import type { CrudFilters } from '@refinedev/core'
import {
  Button,
  Col,
  Divider,
  Flex,
  Form,
  Input,
  Select,
  Typography,
  type FormInstance,
} from 'antd'
import { useState, type MouseEvent, type ReactNode } from 'react'
import {
  contactLabel,
  FIELD_COL,
  propertyLabel,
  splitClientSearch,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { NewPropertyFields } from '@/features/cleaning-jobs/components/NewPropertyFields'
import { useInfiniteSelect } from '@/features/cleaning-jobs/hooks/useInfiniteSelect'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'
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

// A mouse press on a button inside a dropdown would move focus out of the search box and close the
// Select before the click lands. Stopping the press keeps focus where it is.
function keepFocus(event: MouseEvent<HTMLElement>) {
  event.preventDefault()
}

/** The heading of a section that is in a typed-in mode, with a button to pick an existing record. */
function ModeHeader({
  title,
  description,
  actionLabel,
  onAction,
  top,
}: {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
  /** The top-level section (new client) gets a larger title and a divider below. */
  top?: boolean
}) {
  return (
    <Col span={24}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Flex vertical gap={2} style={{ minWidth: 0 }}>
          {/* A real heading, so a screen reader can jump between the sections. */}
          <Typography.Title level={5} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          <Typography.Text type="secondary">{description}</Typography.Text>
        </Flex>
        <Button size="small" icon={<SwapOutlined />} onClick={onAction}>
          {actionLabel}
        </Button>
      </Flex>
      {top ? <Divider style={{ margin: '12px 0 4px' }} /> : null}
    </Col>
  )
}

/** A dropdown footer with one "add new" button under the list. */
function addFooter(label: string, onAdd: () => void) {
  return (menu: ReactNode) => (
    <>
      {menu}
      <Divider style={{ margin: '4px 0' }} />
      <Button type="link" icon={<PlusOutlined />} onMouseDown={keepFocus} onClick={onAdd}>
        {label}
      </Button>
    </>
  )
}

/**
 * Client, Contact and Property.
 *
 * Existing client: Contact and Property are disabled until a client is chosen, and then list only
 * that client's records. Each dropdown has a "New contact" / "New property" item to type one in.
 *
 * New client: when the Client search finds nothing it offers "Enroll new client". That switches to
 * new-client mode (`new_client` is set): Client becomes the first and last name, Contact becomes a
 * contact number, and Property becomes typed-in property details.
 *
 * New contact / new property under an existing client: set when `new_contact` / `new_property` is
 * set (and not in new-client mode). They are read with preserve, so they stay visible while the
 * fields mount.
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const contactId = Form.useWatch('contact_id', form)
  const propertyId = Form.useWatch('property_id', form)
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newContact = Form.useWatch('new_contact', { form, preserve: true })
  const newProperty = Form.useWatch('new_property', { form, preserve: true })
  const isNewClient = newClient !== undefined
  const isNewContact = !isNewClient && newContact !== undefined
  const isNewProperty = !isNewClient && newProperty !== undefined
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

  const enroll = () => {
    // setFieldsValue does not call onValuesChange, so the typed name is not cleared again.
    form.setFieldsValue({
      new_client: splitClientSearch(searchedName),
      new_contact: undefined,
      new_property: undefined,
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

  // The new contact is prefilled with the chosen client's name, split the same way as enroll. The
  // seed is an object even when the name is unknown, so setFieldsValue's deep merge keeps the mode on.
  const chosenClient = clientSelectProps.options.find((option) => option.value === clientId)
  const clientName = typeof chosenClient?.label === 'string' ? chosenClient.label : ''
  // The chosen property's label is its address (line 1, line 2, city, province / state). That is
  // what the map link searches for; postal code and country are not in the label.
  const chosenProperty = propertySelectProps.options.find((option) => option.value === propertyId)
  const propertyAddress = typeof chosenProperty?.label === 'string' ? chosenProperty.label : ''
  const propertyMapUrl = googleMapsSearchUrl(propertyAddress)
  const startNewContact = () => {
    form.setFieldsValue({
      contact_id: undefined,
      new_contact: splitClientSearch(clientName),
    })
  }
  const pickExistingContact = () => {
    form.setFieldsValue({ new_contact: undefined })
  }
  const startNewProperty = () => {
    form.setFieldsValue({ property_id: undefined, new_property: { address_line_1: '' } })
  }
  const pickExistingProperty = () => {
    form.setFieldsValue({ new_property: undefined })
  }

  if (isNewClient) {
    return (
      <>
        <ModeHeader
          top
          title="New client"
          description="No client matched that name. Enter their details below."
          actionLabel="Use an existing client"
          onAction={leaveNewClient}
        />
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
          <Typography.Title level={5} style={{ margin: 0 }}>
            Property details
          </Typography.Title>
        </Col>
        <NewPropertyFields />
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
            popupRender={addFooter('New client', enroll)}
          />
        </Form.Item>
      </Col>

      {isNewContact ? (
        <>
          <ModeHeader
            title="New contact"
            description="Added to the client chosen above."
            actionLabel="Pick an existing contact"
            onAction={pickExistingContact}
          />
          <Col {...FIELD_COL}>
            <Form.Item
              label="First name"
              name={['new_contact', 'first_name']}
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
              name={['new_contact', 'last_name']}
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
        </>
      ) : (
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
              popupRender={addFooter('New contact', startNewContact)}
            />
          </Form.Item>
        </Col>
      )}

      {isNewProperty ? (
        <>
          <ModeHeader
            title="New property"
            description="Added to the client chosen above."
            actionLabel="Pick an existing property"
            onAction={pickExistingProperty}
          />
          <NewPropertyFields />
        </>
      ) : (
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
              popupRender={addFooter('New property', startNewProperty)}
            />
          </Form.Item>
          <Button
            icon={<EnvironmentOutlined />}
            disabled={!propertyMapUrl}
            onClick={() => {
              if (propertyMapUrl) window.open(propertyMapUrl, '_blank', 'noopener,noreferrer')
            }}
          >
            Preview in Google Maps
          </Button>
          {/* Visible text, not a tooltip: a disabled button cannot be reached by keyboard. */}
          {propertyMapUrl ? null : (
            <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
              Choose a property to preview.
            </Typography.Paragraph>
          )}
        </Col>
      )}
    </>
  )
}
