import { useCreate, useCreateMany } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { Form, Input, Select } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, TablesInsert } from '@/types/db'

type FormValues = TablesInsert<'cleaners'> & { company_ids?: string[] }

export function CleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const { mutate: createCleaner, mutation: cleanerMutation } = useCreate()
  const { mutate: createLinks, mutation: linkMutation } = useCreateMany()
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  return (
    <Create
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: cleanerMutation.isPending || linkMutation.isPending,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={({ company_ids = [], ...cleaner }) => {
          createCleaner(
            { resource: 'cleaners', values: cleaner },
            {
              onSuccess: ({ data }) => {
                if (company_ids.length === 0) {
                  void navigate('/cleaners')
                  return
                }
                createLinks(
                  {
                    resource: 'company_cleaners',
                    values: company_ids.map((company_id) => ({ cleaner_id: data.id, company_id })),
                  },
                  {
                    onSuccess: () => {
                      void navigate('/cleaners')
                    },
                  },
                )
              },
            },
          )
        }}
      >
        <Form.Item
          label="First name"
          name="first_name"
          rules={[
            { required: true, whitespace: true, message: 'First name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input placeholder="First name" autoFocus />
        </Form.Item>
        <Form.Item
          label="Middle name"
          name="middle_name"
          normalize={(value: string | undefined) => (value?.trim() ? value.trim() : null)}
          rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
        >
          <Input placeholder="Optional" />
        </Form.Item>
        <Form.Item
          label="Last name"
          name="last_name"
          rules={[
            { required: true, whitespace: true, message: 'Last name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input placeholder="Last name" />
        </Form.Item>
        <Form.Item label="Companies" name="company_ids">
          <Select {...companySelectProps} mode="multiple" placeholder="Optional" />
        </Form.Item>
      </Form>
    </Create>
  )
}
