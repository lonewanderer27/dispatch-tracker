import { useState } from 'react'
import { useInvalidate, useOne } from '@refinedev/core'
import { Edit, useSelect } from '@refinedev/antd'
import { App, Col, Divider, Form, Input, Row } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate, useParams } from 'react-router'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CleanerHoursPeriods } from '@/features/cleaners/components/CleanerHoursPeriods'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import {
  buildCompanyStartedAtPayload,
  toInitialCompanyStartedAt,
} from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Cleaner, CleanerHoursSummary, Company } from '@/types/db'

interface FormValues {
  first_name: string
  middle_name?: string | null
  last_name: string
  company_ids?: string[]
  company_started_at?: Record<string, Dayjs | null>
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

// The cleaner with their company links and capacity hours periods.
type CleanerWithLinks = Cleaner & {
  company_cleaners: {
    company_id: string
    created_at: string
    companies?: { name: string; color_motif?: string | null } | null
  }[]
  cleaners_hours: CleanerHoursSummary[]
}

export function CleanerEdit() {
  const { id = '' } = useParams<{ id: string }>()
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { result: cleaner, query } = useOne<CleanerWithLinks>({
    resource: 'cleaners',
    id,
    meta: {
      select:
        '*, company_cleaners(company_id, created_at, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
    },
  })
  const { selectProps: companySelectProps, query: companyQuery } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })
  const companies = [
    ...(cleaner?.company_cleaners.flatMap((link) =>
      link.companies ? [{ id: link.company_id, ...link.companies }] : [],
    ) ?? []),
    ...(companyQuery.data?.data ?? []),
  ]
  const hasRecordedHours = (cleaner?.cleaners_hours.length ?? 0) > 0
  const initialStartDates = cleaner
    ? toInitialCompanyStartedAt(cleaner.company_cleaners, timeZone)
    : { formDates: {}, isoDates: {} }

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await updateCleanerWithCompanies(supabase, {
        id,
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
        company_started_at: buildCompanyStartedAtPayload({
          companyIds: values.company_ids ?? [],
          pickedDates: values.company_started_at,
          initialIsoDates: initialStartDates.isoDates,
          timeZone,
        }),
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list', 'detail'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Edit
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
      isLoading={query.isLoading}
    >
      {cleaner && (
        <Form
          form={form}
          layout="vertical"
          style={{ maxWidth: 1600 }}
          initialValues={{
            first_name: cleaner.first_name,
            middle_name: cleaner.middle_name,
            last_name: cleaner.last_name,
            company_ids: cleaner.company_cleaners.map((link) => link.company_id),
            company_started_at: initialStartDates.formDates,
            hours: null,
            effective_from: dayjs(todayIso),
            effective_to: null,
          }}
          onFinish={(values) => {
            void save(values)
          }}
        >
          <Row gutter={[24, 0]}>
            <Col xs={24} lg={12}>
              <Divider orientation="left" orientationMargin={0}>
                Cleaner details
              </Divider>
              <Row gutter={12}>
                <Col xs={24} sm={8}>
                  <Form.Item
                    label="First name"
                    name="first_name"
                    rules={[
                      { required: true, whitespace: true, message: 'First name is required' },
                      { max: 100, message: 'Keep it under 100 characters' },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    label="Middle name"
                    name="middle_name"
                    normalize={(value: string | undefined) => (value?.trim() ? value.trim() : null)}
                    rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
                  >
                    <Input placeholder="Optional" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    label="Last name"
                    name="last_name"
                    rules={[
                      { required: true, whitespace: true, message: 'Last name is required' },
                      { max: 100, message: 'Keep it under 100 characters' },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
              </Row>
              <CompanyLinksFields
                companySelectProps={companySelectProps}
                companies={companies}
                todayIso={todayIso}
              />
            </Col>
            <Col xs={24} lg={12}>
              <Divider orientation="left" orientationMargin={0}>
                Capacity hours
              </Divider>
              <CleanerHoursPeriods periods={cleaner.cleaners_hours} todayIso={todayIso} />
              <CapacityHoursFields
                required={!hasRecordedHours}
                hoursLabel={hasRecordedHours ? 'Change hours' : 'Hours'}
                hoursPlaceholder={hasRecordedHours ? 'Leave blank to keep current' : 'e.g. 40'}
              />
            </Col>
          </Row>
        </Form>
      )}
    </Edit>
  )
}
