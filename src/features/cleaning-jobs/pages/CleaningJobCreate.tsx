import { Create, useSelect } from '@refinedev/antd'
import { DatePicker, Form, Input, InputNumber, Select } from 'antd'
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
import {
  dependentFieldsToClear,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import { usePreferredTimeZone } from '@/features/cleaning-jobs/usePreferredTimeZone'
import type { CleaningType, Company } from '@/types/db'

export function CleaningJobCreate() {
  const [form] = Form.useForm<CleaningJobFormValues>()
  const { timeZone } = usePreferredTimeZone()
  const companyId = Form.useWatch('company_id', form)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { selectProps: cleaningTypeSelectProps } = useSelect<CleaningType>({
    resource: 'cleaning_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })

  return (
    // No Save button yet: saving arrives with T3C-F48.
    <Create resource="cleaning_jobs" title="Create cleaning job" footerButtons={<></>}>
      <Form
        form={form}
        layout="vertical"
        onValuesChange={(changed: Partial<CleaningJobFormValues>) => {
          // setFieldsValue does not call onValuesChange again, so this cannot loop.
          form.setFieldsValue(dependentFieldsToClear(changed))
        }}
      >
        <Form.Item
          label="Date and time"
          name="schedule"
          extra={`Times are in ${timeZone}.`}
          rules={[{ required: true, message: 'Choose the date and time' }]}
        >
          <DatePicker
            showTime={{ minuteStep: 15 }}
            format="ddd D MMM YYYY, h:mm A"
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item
          label="Company"
          name="company_id"
          rules={[{ required: true, message: 'Choose a company' }]}
        >
          <Select {...companySelectProps} placeholder="Company" />
        </Form.Item>
        <Form.Item
          label="Cleaning type"
          name="cleaning_type_ids"
          rules={[{ required: true, message: 'Choose at least one cleaning type' }]}
        >
          <Select {...cleaningTypeSelectProps} mode="multiple" placeholder="Cleaning type" />
        </Form.Item>
        <ClientContactPropertyFields form={form} companyId={companyId} />
        <Form.Item
          label="Estimated hours"
          name="est_hours"
          rules={[{ required: true, type: 'number', min: 1, message: 'Enter at least 1 hour' }]}
        >
          <InputNumber min={1} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Rate (CAD)"
          name="rate"
          rules={[{ required: true, type: 'number', min: 0, message: 'Enter the rate' }]}
        >
          <InputNumber min={0} precision={2} prefix="$" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Notes"
          name="notes"
          rules={[{ max: 2000, message: 'Keep it under 2000 characters' }]}
        >
          <Input.TextArea rows={3} placeholder="Optional" />
        </Form.Item>
      </Form>
    </Create>
  )
}
