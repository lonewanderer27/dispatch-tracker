import { useEffect, useMemo, useRef, useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate, useList } from '@refinedev/core'
import { Edit, useForm } from '@refinedev/antd'
import { Col, Form, Input, Row, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, CompanyListRow, CompanySubcontractor, TablesUpdate } from '@/types/db'
import { saveCompany } from '@/features/companies/api/saveCompany'
import { BillingDetailsFields } from '@/features/companies/components/BillingDetailsFields'
import { CompanyContactFields } from '@/features/companies/components/CompanyContactFields'
import { toContactInput } from '@/features/companies/utils/contactForm'
import { SubcontractorsField } from '@/features/companies/components/SubcontractorsField'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
  worksForCompanyIds,
  worksForOptions,
} from '@/features/companies/utils/subcontractorOptions'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { supabase } from '@/shared/supabase'

/**
 * The form values: the company's columns, the billing details (saved to their own row), the
 * parent companies it works for, and the chosen subcontractors.
 */
interface FormValues extends TablesUpdate<'companies'> {
  company_billing_details?: BillingFormValues
  works_for_company_ids?: string[]
  subcontractor_ids?: string[]
}

export function CompanyEdit() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, id, form } = useForm<
    CompanyListRow,
    HttpError,
    FormValues
  >({
    action: 'edit',
    meta: { select: '*, company_billing_details(*)' },
  })
  const isLoading = query?.isLoading ?? false
  const companyId = id === undefined ? undefined : String(id)

  // Every company and relationship link, once. Both lists use liveMode: 'off' because the form
  // already watches the companies resource live; a second live subscription throws.
  const { result: companiesResult, query: listQuery } = useList<Company>({
    resource: 'companies',
    liveMode: 'off',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const { result: linksResult, query: linksQuery } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    liveMode: 'off',
    pagination: { mode: 'off' },
  })
  const companies = companiesResult.data
  const links = linksResult.data
  const listsLoaded = listQuery.isSuccess && linksQuery.isSuccess

  const savedWorksForIds = useMemo(
    () => (companyId ? worksForCompanyIds(companies, links, companyId) : []),
    [companies, links, companyId],
  )
  const savedSubIds = useMemo(
    () => (companyId ? subcontractorIds(companies, links, companyId) : []),
    [companies, links, companyId],
  )
  const parentOptions = useMemo(
    () =>
      (companyId ? worksForOptions(companies, links, companyId) : []).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companies, links, companyId],
  )
  const childOptions = useMemo(
    () =>
      (companyId ? subcontractorOptions(companies, links, companyId) : []).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companies, links, companyId],
  )

  // The saved relationships, filled into the form once, when both lists and the record have loaded.
  const filled = useRef(false)
  useEffect(() => {
    if (!listsLoaded || isLoading || filled.current) return
    filled.current = true
    form.setFieldsValue({
      works_for_company_ids: savedWorksForIds,
      subcontractor_ids: savedSubIds,
    })
  }, [listsLoaded, isLoading, savedWorksForIds, savedSubIds, form])

  // A company with subcontractors cannot work for another, and the other way round.
  const worksFor = Form.useWatch('works_for_company_ids', form)
  const chosen = Form.useWatch('subcontractor_ids', form)
  const hasWorksFor = (worksFor?.length ?? 0) > 0
  const hasSubcontractors = (chosen?.length ?? 0) > 0

  async function onFinish({
    works_for_company_ids,
    subcontractor_ids,
    company_billing_details,
    ...fields
  }: FormValues) {
    if (companyId === undefined) return
    setSaving(true)
    try {
      const nextWorksFor = works_for_company_ids ?? []
      const nextSubs = subcontractor_ids ?? []
      const worksForChanged = !sameIds(nextWorksFor, savedWorksForIds)
      const subsChanged = !sameIds(nextSubs, savedSubIds)
      try {
        await saveCompany(supabase, {
          companyId,
          name: fields.name ?? '',
          colorMotif: fields.color_motif ?? '',
          worksForCompanyIds: worksForChanged ? nextWorksFor : null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: subsChanged ? nextSubs : null,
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
    <Edit
      saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !listsLoaded }}
      isLoading={isLoading}
    >
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: FormValues) => void onFinish(values)}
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
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <Form.Item
              label="Color"
              name="color_motif"
              rules={[{ required: true, message: 'Color is required' }]}
            >
              <ColorMotifSelect block />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6} style={hasSubcontractors ? { display: 'none' } : undefined}>
            <WorksForCompanyField options={parentOptions} hidden={hasSubcontractors} />
          </Col>
          <Col xs={24} md={12} xl={6} style={hasWorksFor ? { display: 'none' } : undefined}>
            <SubcontractorsField options={childOptions} hidden={hasWorksFor} />
          </Col>
        </Row>
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Edit>
  )
}
