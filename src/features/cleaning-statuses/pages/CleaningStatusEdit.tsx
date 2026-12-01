import type { HttpError } from '@refinedev/core'
import { Edit, useForm } from '@refinedev/antd'
import { Form, Input, InputNumber } from 'antd'
import type { CleaningStatus, TablesUpdate } from '@/types/db'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'

export function CleaningStatusEdit() {
  const { formProps, saveButtonProps, query } = useForm<
    CleaningStatus,
    HttpError,
    TablesUpdate<'cleaning_statuses'>
  >({ action: 'edit' })
  const isLoading = query?.isLoading ?? false

  return (
    <Edit saveButtonProps={saveButtonProps} isLoading={isLoading}>
      <Form {...formProps} layout="vertical">
        <Form.Item
          label="Order"
          name="sort_order"
          rules={[
            { required: true, message: 'Sort order is required' },
            { type: 'number', min: 0, message: 'Must be 0 or greater' },
          ]}
        >
          <InputNumber min={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Name"
          name="name"
          rules={[
            { required: true, whitespace: true, message: 'Name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          label="Color"
          name="color_motif"
          rules={[{ required: true, message: 'Color is required' }]}
        >
          <ColorMotifSelect />
        </Form.Item>
      </Form>
    </Edit>
  )
}
