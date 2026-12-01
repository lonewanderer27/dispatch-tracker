import type { CrudFilters } from '@refinedev/core'
import { Col, Form, Select, type FormInstance } from 'antd'
import {
  contactLabel,
  FIELD_COL,
  propertyLabel,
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
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const contactId = Form.useWatch('contact_id', form)
  const propertyId = Form.useWatch('property_id', form)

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

  return (
    <>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Client"
          name="client_id"
          rules={[{ required: true, message: 'Choose a client' }]}
        >
          <Select {...clientSelectProps} allowClear placeholder="Search client by name" />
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
