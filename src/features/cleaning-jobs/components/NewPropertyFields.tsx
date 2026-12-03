import { EnvironmentOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { Button, Col, Form, Input, InputNumber, Select, Typography } from 'antd'
import {
  FIELD_COL,
  newPropertyMapUrl,
  type NewPropertyValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import type { Tables } from '@/types/db'

/**
 * The typed-in property details (the new_property form value), shared by the new-client section and
 * the new-property section. Renders grid columns, so it goes inside a Row.
 */
export function NewPropertyFields() {
  // preserve: the fields are set before they mount, so read the whole store.
  const newProperty = Form.useWatch<NewPropertyValues | undefined>('new_property', {
    preserve: true,
  })
  const mapUrl = newPropertyMapUrl(newProperty)
  const { selectProps: propertyTypeSelectProps } = useSelect<Tables<'property_types'>>({
    resource: 'property_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })

  return (
    <>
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
          rules={[
            {
              required: true,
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
          name={['new_property', 'parking_instructions']}
          rules={[{ max: 1000, message: 'Keep it under 1000 characters' }]}
        >
          <Input.TextArea rows={2} placeholder="Optional" />
        </Form.Item>
      </Col>
    </>
  )
}
