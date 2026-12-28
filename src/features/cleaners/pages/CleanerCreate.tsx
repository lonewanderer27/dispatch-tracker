import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { App, Col, Divider, Form, Input, Row } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import { CapacityHoursFields } from '@/features/cleaners/components/CapacityHoursFields'
import { CompanyLinksFields } from '@/features/cleaners/components/CompanyLinksFields'
import { toCapacityHoursPayload, todayInTimeZone } from '@/features/cleaners/utils/cleanerHours'
import { buildCompanyStartedAtPayload } from '@/features/cleaners/utils/companyStartDates'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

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

export function CleanerCreate() {
  const [form] = Form.useForm<FormValues>()
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  // Static message.error does not render under React 19 (see CleanerList for the same fix).
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const { selectProps: companySelectProps, query: companyQuery } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
  })

  const save = async (values: FormValues) => {
    setSaving(true)
    try {
      await createCleanerWithCompanies(supabase, {
        first_name: values.first_name,
        middle_name: values.middle_name,
        last_name: values.last_name,
        company_ids: values.company_ids ?? [],
        company_started_at: buildCompanyStartedAtPayload({
          companyIds: values.company_ids ?? [],
          pickedDates: values.company_started_at,
          timeZone,
        }),
        ...toCapacityHoursPayload(values),
      })
      await invalidate({ resource: 'cleaners', invalidates: ['list'] })
      void navigate('/cleaners')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create
      resource="cleaners"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        style={{ maxWidth: 1600 }}
        initialValues={{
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
                  <Input placeholder="First name" autoFocus />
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
                  <Input placeholder="Last name" />
                </Form.Item>
              </Col>
            </Row>
            <CompanyLinksFields
              companySelectProps={companySelectProps}
              companies={companyQuery.data?.data}
              todayIso={todayIso}
            />
          </Col>
          <Col xs={24} lg={12}>
            <Divider orientation="left" orientationMargin={0}>
              Capacity hours
            </Divider>
            <CapacityHoursFields required />
          </Col>
        </Row>
      </Form>
    </Create>
  )
}
