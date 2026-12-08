import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useForm } from '@refinedev/antd'
import { Col, Form, Input, Row, message } from 'antd'
import { useNavigate } from 'react-router'
import type { TablesInsert } from '@/types/db'
import { saveCompany } from '@/features/companies/api/saveCompany'
import { BillingDetailsFields } from '@/features/companies/components/BillingDetailsFields'
import { CompanyContactFields } from '@/features/companies/components/CompanyContactFields'
import { toContactInput } from '@/features/companies/utils/contactForm'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { DEFAULT_COLOR_MOTIF } from '@/shared/color-motif/colorMotif'
import { supabase } from '@/shared/supabase'

interface FormValues extends TablesInsert<'companies'> {
  company_billing_details?: BillingFormValues
}

export function CompanyCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps } = useForm<TablesInsert<'companies'>>({ action: 'create' })

  // The company, its billing details and (none yet) its subcontractors are added by one save_company
  // call, as one transaction. A new company has no subcontractors: they are picked on the Edit page.
  async function onFinish({ company_billing_details, ...fields }: FormValues) {
    setSaving(true)
    try {
      try {
        await saveCompany(supabase, {
          companyId: null,
          name: fields.name,
          colorMotif: fields.color_motif ?? DEFAULT_COLOR_MOTIF,
          worksForCompanyId: fields.works_for_company_id ?? null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: null,
        })
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Save failed'
        void message.error(`The company was not saved: ${reason}`)
        return
      }

      await invalidate({ resource: 'companies', invalidates: ['all'] })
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
            <WorksForCompanyField />
          </Col>
        </Row>
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Create>
  )
}
