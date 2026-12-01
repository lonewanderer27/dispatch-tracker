import { useSelect } from '@refinedev/antd'
import { Col, Form, Select, type FormInstance } from 'antd'
import {
  contactLabel,
  FIELD_COL,
  propertyLabel,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import type { Client, Contact, Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
  /** The chosen company. When set, only that company's clients are listed. */
  companyId: string | undefined
}

/**
 * Client, Contact and Property. Contact and Property are disabled until a client is chosen, and
 * then list only that client's records.
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)

  const { selectProps: clientSelectProps } = useSelect<Client>({
    resource: 'clients',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
  })
  const { selectProps: contactSelectProps } = useSelect<Contact>({
    resource: 'contacts',
    optionLabel: contactLabel,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: propertySelectProps } = useSelect<Tables<'properties'>>({
    resource: 'properties',
    optionLabel: propertyLabel,
    optionValue: 'id',
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    onSearch: (value) => (value ? [{ field: 'address_line_1', operator: 'contains', value }] : []),
  })

  return (
    <>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Client"
          name="client_id"
          rules={[{ required: true, message: 'Choose a client' }]}
        >
          <Select {...clientSelectProps} placeholder="Search client by name" />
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
            disabled={!clientId}
            placeholder={clientId ? 'Search property' : 'Choose a client first'}
          />
        </Form.Item>
      </Col>
    </>
  )
}
