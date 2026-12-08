import { EnvironmentOutlined } from '@ant-design/icons'
import type { CrudFilters } from '@refinedev/core'
import { Button, Col, Form, Select, Typography, type FormInstance } from 'antd'
import { PropertyFields } from '@/shared/property/PropertyFields'
import { ModeHeader } from '@/features/cleaning-jobs/components/ModeParts'
import { addFooter } from '@/features/cleaning-jobs/utils/addFooter'
import { useInfiniteSelect } from '@/features/cleaning-jobs/hooks/useInfiniteSelect'
import {
  FIELD_COL,
  propertyLabel,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'
import type { Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
}

// A stable array: the property fields watch this path.
const NEW_PROPERTY_PATH: (string | number)[] = ['new_property']

function propertySearch(text: string): CrudFilters {
  return text ? [{ field: 'address_line_1', operator: 'contains', value: text }] : []
}

/**
 * The Property of a job, under Job details. It goes inside a `Row`.
 *
 * Existing client: Property is disabled until a client is chosen, and then lists only that client's
 * properties, with a "New property" item to type one in and a "Preview in Google Maps" button.
 *
 * New client (`new_client` is set): shows the typed-in property details instead.
 *
 * New property under an existing client: set when `new_property` is set. It is read with preserve,
 * so it stays visible while the fields mount.
 */
export function JobPropertyFields({ form }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const propertyId = Form.useWatch('property_id', form)
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newProperty = Form.useWatch('new_property', { form, preserve: true })
  const isNewClient = newClient !== undefined
  const isNewProperty = !isNewClient && newProperty !== undefined

  const { selectProps: propertySelectProps } = useInfiniteSelect<Tables<'properties'>>({
    resource: 'properties',
    permanentFilters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    label: propertyLabel,
    searchFilters: propertySearch,
    selectedId: propertyId,
    enabled: Boolean(clientId),
  })

  // The chosen property's label is its address (line 1, line 2, city, province / state). That is
  // what the map link searches for; postal code and country are not in the label.
  const chosenProperty = propertySelectProps.options.find((option) => option.value === propertyId)
  const propertyAddress = typeof chosenProperty?.label === 'string' ? chosenProperty.label : ''
  const propertyMapUrl = googleMapsSearchUrl(propertyAddress)
  const startNewProperty = () => {
    form.setFieldsValue({ property_id: undefined, new_property: { address_line_1: '' } })
  }
  const pickExistingProperty = () => {
    form.setFieldsValue({ new_property: undefined })
  }

  if (isNewClient) {
    return (
      <>
        <Col span={24}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Property details
          </Typography.Title>
        </Col>
        <PropertyFields namePath={NEW_PROPERTY_PATH} />
      </>
    )
  }

  if (isNewProperty) {
    return (
      <>
        <ModeHeader
          title="New property"
          description="Added to the client chosen above."
          actionLabel="Pick an existing property"
          onAction={pickExistingProperty}
        />
        <PropertyFields namePath={NEW_PROPERTY_PATH} />
      </>
    )
  }

  return (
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
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 24px' }}>
          Choose a property to preview.
        </Typography.Paragraph>
      )}
    </Col>
  )
}
