import { useEffect, useMemo, useRef, useState } from 'react'
import type { HttpError } from '@refinedev/core'
import { useInvalidate, useList, useUpdate } from '@refinedev/core'
import { Edit, useForm } from '@refinedev/antd'
import { Form, Input, message } from 'antd'
import { useNavigate } from 'react-router'
import type { Company, TablesUpdate } from '@/types/db'
import { assignSubcontractorCompany } from '@/features/companies/api/assignSubcontractorCompany'
import { SubcontractorsField } from '@/features/companies/components/SubcontractorsField'
import { WorksForCompanyField } from '@/features/companies/components/WorksForCompanyField'
import {
  sameIds,
  subcontractorIds,
  subcontractorOptions,
} from '@/features/companies/utils/subcontractorOptions'
import { ColorMotifSelect } from '@/shared/color-motif/ColorMotifSelect'
import { supabase } from '@/shared/supabase'

/** The form values: the company's columns plus the chosen subcontractors (not a column). */
interface FormValues extends TablesUpdate<'companies'> {
  subcontractor_ids?: string[]
}

export function CompanyEdit() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { mutateAsync: updateCompany } = useUpdate()
  const [saving, setSaving] = useState(false)
  const { formProps, saveButtonProps, query, id, form } = useForm<Company, HttpError, FormValues>({
    action: 'edit',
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

  // The company's own fields are saved first, then its subcontractors by assign_subcontractor_company.
  async function onFinish({ subcontractor_ids, ...fields }: FormValues) {
    if (companyId === undefined) return
    setSaving(true)
    try {
      try {
        await updateCompany({
          resource: 'companies',
          id: companyId,
          values: fields,
          successNotification: false,
        })
      } catch {
        return // Refine has shown the error. The subcontractors are not touched.
      }

      const ids = subcontractor_ids ?? []
      if (!fields.works_for_company_id && !sameIds(ids, savedIds)) {
        try {
          await assignSubcontractorCompany(supabase, {
            parentCompanyId: companyId,
            childCompanyIds: ids,
          })
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Save failed'
          void message.error(`The company was saved, but its subcontractors were not: ${reason}`)
          return
        }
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
      </Form>
    </Edit>
  )
}
