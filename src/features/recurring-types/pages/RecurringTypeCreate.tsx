import { Create, useForm } from '@refinedev/antd'
import { Form, Input, InputNumber } from 'antd'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { DEFAULT_COLOR_MOTIF } from '@/shared/color-motif/colorMotif'
import type { TablesInsert } from '@/types/db'

export function RecurringTypeCreate() {
  const { formProps, saveButtonProps } = useForm<TablesInsert<'recurring_types'>>({
    action: 'create',
  })

  return (
    <Create saveButtonProps={saveButtonProps}>
      <Form {...formProps} layout="vertical">
        <Form.Item
          label="Name"
          name="name"
          rules={[
            { required: true, whitespace: true, message: 'Name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input placeholder="e.g. Quarterly" autoFocus />
        </Form.Item>
        <Form.Item
          label="Code"
          name="code"
          rules={[
            { required: true, whitespace: true, message: 'Code is required' },
            { max: 50, message: 'Keep it under 50 characters' },
            {
              pattern: /^[a-z][a-z0-9_]*$/,
              message:
                'Start with a lowercase letter and use only lowercase letters, numbers, or _',
            },
          ]}
        >
          <Input placeholder="e.g. quarterly" />
        </Form.Item>
        <Form.Item
          label="Color"
          name="color_motif"
          initialValue={DEFAULT_COLOR_MOTIF}
          rules={[{ required: true, message: 'Color is required' }]}
        >
          <ColorMotifSelect />
        </Form.Item>
        <Form.Item
          label="Order"
          name="sort_order"
          initialValue={1000}
          rules={[
            { required: true, message: 'Sort order is required' },
            { type: 'number', min: 0, message: 'Must be 0 or greater' },
          ]}
        >
          <InputNumber min={0} style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Create>
  )
}
