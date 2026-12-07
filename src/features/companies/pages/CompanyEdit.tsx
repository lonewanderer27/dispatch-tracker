import { useEffect, useMemo, useRef, useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate, useList } from '@refinedev/core'
import { Edit, useForm } from '@refinedev/antd'
import { Form, Input, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, CompanyListRow, TablesUpdate } from '@/types/db'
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
} from '@/features/companies/utils/subcontractorOptions'
import { toBillingInput, type BillingFormValues } from '@/features/companies/utils/billingForm'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { supabase } from '@/shared/supabase'

/**
 * The form values: the company's columns, the billing details (saved to their own row) and the
 * chosen subcontractors (not a column).
 */
interface FormValues extends TablesUpdate<'companies'> {
  company_billing_details?: BillingFormValues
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

  // Every company, once. The options and the saved subcontractors are worked out from this list.
  // The form already watches the companies resource live; a second live subscription to it throws.
  const { result, query: listQuery } = useList<Company>({
    resource: 'companies',
    liveMode: 'off',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const companies = result.data
  const listLoaded = listQuery.isSuccess
  const savedIds = useMemo(
    () => (companyId ? subcontractorIds(companies, companyId) : []),
    [companies, companyId],
  )
  const options = useMemo(
    () =>
      (companyId ? subcontractorOptions(companies, companyId) : []).map((company) => ({
        label: company.name,
        value: company.id,
        motif: company.color_motif,
      })),
    [companies, companyId],
  )

  // The saved subcontractors, filled into the form once, when the list has loaded. Save waits for
  // that: a save before then would send an empty list and unlink them all.
  const filled = useRef(false)
  // Wait for the company to load too: the form is mounted only then, and a value set before that is lost.
  useEffect(() => {
    if (!listLoaded || isLoading || filled.current) return
    filled.current = true
    form.setFieldValue('subcontractor_ids', savedIds)
  }, [listLoaded, isLoading, savedIds, form])

  // A company with subcontractors cannot work for another, and the other way round.
  const worksFor = Form.useWatch('works_for_company_id', form)
  const chosen = Form.useWatch('subcontractor_ids', form)
  const hasSubcontractors = (chosen?.length ?? 0) > 0

  // One save_company call writes the company, its billing details and its subcontractors, as one
  // transaction: if any part is refused, nothing is saved. The subcontractors are sent only when the
  // list changed, and never for a company that works for another.
  async function onFinish({ subcontractor_ids, company_billing_details, ...fields }: FormValues) {
    if (companyId === undefined) return
    setSaving(true)
    try {
      const ids = subcontractor_ids ?? []
      const changed = !fields.works_for_company_id && !sameIds(ids, savedIds)
      try {
        await saveCompany(supabase, {
          companyId,
          name: fields.name ?? '',
          colorMotif: fields.color_motif ?? '',
          worksForCompanyId: fields.works_for_company_id ?? null,
          contact: toContactInput(fields),
          billing: toBillingInput(company_billing_details),
          subcontractorIds: changed ? ids : null,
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
    <Edit
      saveButtonProps={{ ...saveButtonProps, loading: saving, disabled: !listLoaded }}
      isLoading={isLoading}
    >
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: FormValues) => void onFinish(values)}
      >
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
        <Form.Item
          label="Color"
          name="color_motif"
          rules={[{ required: true, message: 'Color is required' }]}
        >
          <ColorMotifSelect />
        </Form.Item>
        {/* A company with subcontractors cannot work for another, and the other way round, so each
            field is hidden while the other one is set. Hidden fields stay mounted and keep their value. */}
        <WorksForCompanyField
          excludeId={companyId}
          savedParentId={query?.data?.data.works_for_company_id}
          hidden={hasSubcontractors}
        />
        <SubcontractorsField options={options} hidden={Boolean(worksFor)} />
        <CompanyContactFields />
        <BillingDetailsFields />
      </Form>
    </Edit>
  )
}
