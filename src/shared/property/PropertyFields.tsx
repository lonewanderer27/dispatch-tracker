import { EnvironmentOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { Button, Col, Form, Input, InputNumber, Select, Typography } from 'antd'
import {
  PROPERTY_FIELD_COL,
  PROPERTY_FIELD_COL_FOUR,
  propertyMapUrl,
  type PropertyValues,
} from '@/shared/property/propertyForm'
import type { Tables } from '@/types/db'

interface Props {
  /**
   * Where the property values sit in the form: ['new_property'] when the property is one part of a
   * bigger form, [] when the whole form is the property. Pass a stable array (a module constant),
   * because the fields watch this path.
   */
  namePath: (string | number)[]
  /** Square feet is required by default. The Edit Client page turns it off. */
  requireSqft?: boolean
  /** Four across from lg. The Edit Client page uses it. Default: two across from md. */
  fourAcross?: boolean
}

/**
 * The property fields (type, square feet, address, country, parking) with a "Preview in Google Maps"
 * button. Renders grid columns, so it goes inside a Row.
 */
export function PropertyFields({ namePath, requireSqft = true, fourAcross = false }: Props) {
  const fieldCol = fourAcross ? PROPERTY_FIELD_COL_FOUR : PROPERTY_FIELD_COL
  // preserve: the fields are set before they mount, so read the whole store.
  const property = Form.useWatch<PropertyValues | undefined>(namePath, { preserve: true })
  const mapUrl = propertyMapUrl(property)
  const { selectProps: propertyTypeSelectProps } = useSelect<Tables<'property_types'>>({
    resource: 'property_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const name = (field: keyof PropertyValues) => [...namePath, field]

  return (
    <>
      <Col {...fieldCol}>
        <Form.Item
          label="Property type"
          name={name('property_type_id')}
          rules={[{ required: true, message: 'Choose the property type' }]}
        >
          <Select {...propertyTypeSelectProps} placeholder="Property type" />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Square feet"
          name={name('sqft')}
          rules={[
            {
              required: requireSqft,
              type: 'number',
              min: 1,
              max: 1000000,
              message: 'Enter square feet from 1 to 1,000,000',
            },
          ]}
        >
          <InputNumber min={1} max={1000000} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Address line 1"
          name={name('address_line_1')}
          rules={[
            { required: true, whitespace: true, message: 'Address line 1 is required' },
            { max: 200, message: 'Keep it under 200 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Address line 2"
          name={name('address_line_2')}
          rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
        >
          <Input placeholder="Optional" />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="City"
          name={name('city')}
          rules={[
            { required: true, whitespace: true, message: 'City is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Province / state"
          name={name('province_state')}
          rules={[
            { required: true, whitespace: true, message: 'Province or state is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Postal code"
          name={name('postal_code')}
          rules={[
            { required: true, whitespace: true, message: 'Postal code is required' },
            { max: 20, message: 'Keep it under 20 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col {...fieldCol}>
        <Form.Item
          label="Country code"
          name={name('country_code')}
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
          <Button
            icon={<EnvironmentOutlined />}
            disabled={!mapUrl}
            onClick={() => {
              if (mapUrl) window.open(mapUrl, '_blank', 'noopener,noreferrer')
            }}
          >
            Preview in Google Maps
          </Button>
          {/* Visible text, not a tooltip: a disabled button cannot be reached by keyboard. */}
          {mapUrl ? null : (
            <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
              Fill in the address to preview.
            </Typography.Paragraph>
          )}
        </Form.Item>
      </Col>
      <Col span={24}>
        <Form.Item
          label="Parking instructions"
          name={name('parking_instructions')}
          rules={[{ max: 1000, message: 'Keep it under 1000 characters' }]}
        >
          <Input.TextArea rows={2} placeholder="Optional" />
        </Form.Item>
      </Col>
    </>
  )
}
