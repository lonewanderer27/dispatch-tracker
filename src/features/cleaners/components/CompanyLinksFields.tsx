import { useMemo } from 'react'
import { CloseOutlined } from '@ant-design/icons'
import { Button, DatePicker, Flex, Form, Select, Typography, theme, type SelectProps } from 'antd'
import dayjs from 'dayjs'
import { CompanyTag } from '@/shared/company/CompanyTag'

export interface CompanyLinkOption {
  id: string
  name: string
  color_motif?: string | null
}

interface Props {
  companySelectProps: SelectProps
  companies?: readonly CompanyLinkOption[]
  todayIso: string
  required?: boolean
}

interface AddCompanySelectProps {
  value?: string[]
  onChange?: (next: string[]) => void
  companySelectProps: SelectProps
  onCompanyAdded: (companyId: string) => void
}

function AddCompanySelect({
  value = [],
  onChange,
  companySelectProps,
  onCompanyAdded,
}: AddCompanySelectProps) {
  const selected = new Set(value)
  const availableOptions = (companySelectProps.options ?? []).filter(
    (option) =>
      option.value !== undefined && option.value !== null && !selected.has(String(option.value)),
  )
  const allAdded = (companySelectProps.options?.length ?? 0) > 0 && availableOptions.length === 0

  return (
    <Select
      {...companySelectProps}
      aria-label="Add company"
      value={null}
      options={availableOptions}
      disabled={allAdded}
      placeholder={allAdded ? 'All companies added' : 'Add company'}
      onSelect={(selectedValue: string | number) => {
        const companyId = String(selectedValue)
        if (selected.has(companyId)) return
        onCompanyAdded(companyId)
        onChange?.([...value, companyId])
      }}
    />
  )
}

/**
 * Shared Companies assignment section: renders one compact row per assigned company (with its
 * colored `CompanyTag`, "Started working at" `DatePicker`, and remove button) plus an "Add company"
 * selector below. Stores `company_ids` and `company_started_at` in the enclosing AntD form.
 */
export function CompanyLinksFields({
  companySelectProps,
  companies,
  todayIso,
  required = false,
}: Props) {
  const { token } = theme.useToken()
  const form = Form.useFormInstance()
  const companyIds = (Form.useWatch('company_ids', form) as string[] | undefined) ?? []

  const companyById = useMemo(() => {
    const map = new Map<string, { name: string; color_motif?: string | null }>()
    for (const option of companySelectProps.options ?? []) {
      if (option.value !== undefined && option.value !== null) {
        const label =
          typeof option.label === 'string'
            ? option.label
            : typeof option.label === 'number'
              ? String(option.label)
              : 'Company'
        map.set(String(option.value), { name: label })
      }
    }
    for (const company of companies ?? []) {
      map.set(company.id, { name: company.name, color_motif: company.color_motif })
    }
    return map
  }, [companySelectProps.options, companies])

  const handleAdd = (companyId: string) => {
    if (!form.getFieldValue(['company_started_at', companyId])) {
      form.setFieldValue(['company_started_at', companyId], dayjs(todayIso))
    }
  }

  const handleRemove = (companyId: string) => {
    form.setFieldValue(['company_started_at', companyId], undefined)
    form.setFieldValue(
      'company_ids',
      companyIds.filter((id) => id !== companyId),
    )
  }

  return (
    <Form.Item label="Companies" required={required} style={{ marginBottom: 16 }}>
      <Flex vertical gap={8}>
        {companyIds.length > 0 && (
          <Flex
            vertical
            style={{
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: token.borderRadiusLG,
              padding: '6px 10px',
            }}
          >
            <Flex
              justify="space-between"
              align="center"
              style={{ paddingBottom: 4, marginBottom: 2 }}
            >
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Company
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12, paddingRight: 28 }}>
                Started working at
              </Typography.Text>
            </Flex>
            {companyIds.map((companyId, index) => {
              const company = companyById.get(companyId) ?? { name: 'Company' }
              return (
                <Flex
                  key={companyId}
                  justify="space-between"
                  align="center"
                  gap={8}
                  style={{
                    padding: '6px 0',
                    borderTop: index === 0 ? undefined : `1px solid ${token.colorBorderSecondary}`,
                  }}
                >
                  <CompanyTag company={company} style={{ marginInlineEnd: 0 }} />
                  <Flex align="center" gap={4}>
                    <Form.Item
                      name={['company_started_at', companyId]}
                      rules={[
                        {
                          required: true,
                          message: 'Pick when this cleaner started with the company',
                        },
                      ]}
                      style={{ marginBottom: 0 }}
                    >
                      <DatePicker
                        allowClear={false}
                        size="small"
                        aria-label={`Started working at ${company.name}`}
                      />
                    </Form.Item>
                    <Button
                      type="text"
                      size="small"
                      icon={<CloseOutlined />}
                      aria-label={`Remove ${company.name}`}
                      onClick={() => {
                        handleRemove(companyId)
                      }}
                    />
                  </Flex>
                </Flex>
              )
            })}
          </Flex>
        )}
        <Form.Item
          name="company_ids"
          rules={
            required ? [{ required: true, message: 'Choose at least one company' }] : undefined
          }
          style={{ marginBottom: 0 }}
        >
          <AddCompanySelect companySelectProps={companySelectProps} onCompanyAdded={handleAdd} />
        </Form.Item>
      </Flex>
    </Form.Item>
  )
}
