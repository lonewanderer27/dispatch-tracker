import type { CrudFilters } from '@refinedev/core'
import { Col, Form, Input, Select, type FormInstance } from 'antd'
import { useState } from 'react'
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'
import { ModeHeader } from '@/features/cleaning-jobs/components/ModeParts'
import { addFooter } from '@/features/cleaning-jobs/utils/addFooter'
import { useInfiniteSelect } from '@/features/cleaning-jobs/hooks/useInfiniteSelect'
import {
  contactLabel,
  FIELD_COL,
  splitClientSearch,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import type { Client, Contact } from '@/types/db'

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

/**
 * Client and Contact (Property is in `JobPropertyFields`, under Job details).
 *
 * Existing client: Contact is disabled until a client is chosen, and then lists only that client's
 * contacts. The dropdown has a "New contact" item to type one in. Once a contact is chosen, its
 * Messenger link and WhatsApp number show under it, read-only.
 *
 * New client: when the Client search finds nothing it offers "Enroll new client". That switches to
 * new-client mode (`new_client` is set): Client becomes the first and last name, and Contact becomes
 * a contact number.
 *
 * New contact under an existing client: set when `new_contact` is set (and not in new-client mode).
 * It is read with preserve, so it stays visible while the fields mount.
 */
export function ClientContactFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const contactId = Form.useWatch('contact_id', form)
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newContact = Form.useWatch('new_contact', { form, preserve: true })
  const isNewClient = newClient !== undefined
  const isNewContact = !isNewClient && newContact !== undefined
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
  const startNewContact = () => {
    form.setFieldsValue({
      contact_id: undefined,
      new_contact: splitClientSearch(clientName),
    })
  }
  const pickExistingContact = () => {
    form.setFieldsValue({ new_contact: undefined })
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
              rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
            >
              <Input inputMode="tel" />
            </Form.Item>
          </Col>
          <Col {...FIELD_COL}>
            <Form.Item
              label="Messenger link"
              name={['new_contact', 'messenger_link']}
              rules={[{ max: 500, message: 'Keep it under 500 characters' }]}
            >
              <Input placeholder="Optional, e.g. https://m.me/username" />
            </Form.Item>
          </Col>
          <Col {...FIELD_COL}>
            <Form.Item
              label="WhatsApp"
              name={['new_contact', 'whatsapp']}
              rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
            >
              <Input inputMode="tel" placeholder="Optional, e.g. +61 400 000 000" />
            </Form.Item>
          </Col>
        </>
      ) : (
        <>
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
          <ContactChannelFields contactId={contactId} />
        </>
      )}
    </>
  )
}
