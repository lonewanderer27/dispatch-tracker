import { useMemo, useState } from 'react'
import { useInvalidate, useList } from '@refinedev/core'
import { Create, useForm } from '@refinedev/antd'
import { Col, Form, Input, Row, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, CompanySubcontractor, TablesInsert } from '@/types/db'
import { saveCompany } from '@/features/companies/api/saveCompany'
import { BillingDetailsFields } from '@/features/companies/components/BillingDetailsFields'
import { CompanyContactFields } from '@/features/companies/components/CompanyContactFields'
import { toContactInput } from '@/features/companies/utils/contactForm'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { worksForOptions } from '@/features/companies/utils/subcontractorOptions'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { DEFAULT_COLOR_MOTIF } from '@/shared/color-motif/colorMotif'
import { supabase } from '@/shared/supabase'

interface FormValues extends TablesInsert<'companies'> {
  company_billing_details?: BillingFormValues
  works_for_company_ids?: string[]
}

export function CompanyCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps } = useForm<TablesInsert<'companies'>>({ action: 'create' })

  const { result: companiesResult } = useList<Company>({
    resource: 'companies',
    liveMode: 'off',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    liveMode: 'off',
    pagination: { mode: 'off' },
  })
  const parentOptions = useMemo(
    () =>
      worksForOptions(companiesResult.data, linksResult.data).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companiesResult.data, linksResult.data],
  )

  // The company, its billing details and any parent companies it works for are added by one
  // save_company call, as one transaction. Subcontractors are picked on the Edit page.
  async function onFinish({
    company_billing_details,
    works_for_company_ids,
    ...fields
  }: FormValues) {
    setSaving(true)
    try {
      const parentIds = works_for_company_ids ?? []
      try {
        await saveCompany(supabase, {
          companyId: null,
          name: fields.name,
          colorMotif: fields.color_motif ?? DEFAULT_COLOR_MOTIF,
          worksForCompanyIds: parentIds.length > 0 ? parentIds : null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: null,
        })
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Save failed'
        void message.error(`The company was not saved: ${reason}`)
        return
      }

      await Promise.all([
        invalidate({ resource: 'companies', invalidates: ['all'] }),
        invalidate({ resource: 'company_subcontractors', invalidates: ['all'] }),
      ])
      void message.success('Company saved')
      void navigate('/companies')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create saveButtonProps={{ ...saveButtonProps, loading: saving }}>
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values) => void onFinish(values as FormValues)}
      >
        <Row gutter={16}>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Name"
              name="name"
              rules={[
                { required: true, whitespace: true, message: 'Name is required' },
                { max: 200, message: 'Keep it under 200 characters' },
              ]}
            >
              <Input placeholder="Company name" autoFocus />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Color"
              name="color_motif"
              initialValue={DEFAULT_COLOR_MOTIF}
              rules={[{ required: true, message: 'Color is required' }]}
            >
              <ColorMotifSelect block />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <WorksForCompanyField options={parentOptions} />
          </Col>
        </Row>
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Create>
  )
}
