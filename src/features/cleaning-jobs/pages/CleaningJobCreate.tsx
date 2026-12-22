import { useRef } from 'react'
import { Create, useSelect } from '@refinedev/antd'
import { App, Col, Divider, Form, Row, Select, Typography } from 'antd'
import { useNavigate } from 'react-router'
import { ClientContactFields } from '@/features/cleaning-jobs/components/ClientContactFields'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'
import { JobNotesField } from '@/features/cleaning-jobs/components/JobNotesField'
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobPropertyFields } from '@/features/cleaning-jobs/components/JobPropertyFields'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import {
  dependentFieldsToClear,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'
import { buildCreateJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

export function CleaningJobCreate() {
  const [form] = Form.useForm<CleaningJobFormValues>()
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  // Static message.error does not render under React 19; use the App instance (as CleanerCreate does).
  const { message } = App.useApp()
  const { mutate: createJob, isPending } = useCreateCleaningJob()
  // True from the moment a save starts until it settles (success or failure).
  const savingRef = useRef(false)
  // Save stays disabled until every required field is valid and the time zone has loaded (the
  // date is read in that zone, so saving earlier would use the default zone).
  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && isLoaded
  const schedule = Form.useWatch('schedule', form)
  const companyId = Form.useWatch('company_id', form)
  const clientId = Form.useWatch('client_id', form)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  // The chosen company's name for the cleaners hint; empty until a company is chosen.
  const companyLabel = companySelectProps.options?.find(
    (option) => option.value === companyId,
  )?.label
  const companyName = typeof companyLabel === 'string' ? companyLabel : undefined

  return (
    <Create
      resource="cleaning_jobs"
      title="Create cleaning job"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        disabled: !canSave,
        loading: isPending,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => {
          // Enter in a text field also submits the form, and two quick clicks can both pass validation
          // before the button shows its loading state. A ref is set at once, so only one save runs.
          if (savingRef.current) return
          let payload: ReturnType<typeof buildCreateJobPayload>
          try {
            payload = buildCreateJobPayload(values, timeZone)
          } catch {
            // The form's own validation should have stopped this; say so rather than do nothing.
            void message.error('Check the form and try again.')
            return
          }
          savingRef.current = true
          createJob(payload, {
            onSuccess: () => {
              void message.success('Cleaning job created')
              void navigate('/cleaning-jobs')
            },
            onError: (error) => {
              void message.error(jobSaveErrorMessage(error))
            },
            onSettled: () => {
              savingRef.current = false
            },
          })
        }}
        style={{ maxWidth: 1600 }}
        onValuesChange={(changed: Partial<CleaningJobFormValues>) => {
          // setFieldsValue does not call onValuesChange again, so this cannot loop.
          const current = form.getFieldsValue(true) as Partial<CleaningJobFormValues>
          form.setFieldsValue(dependentFieldsToClear(changed, current))
        }}
      >
        {/* Shown while Save is off, so the reason is visible and read out to screen readers. */}
        {canSave ? null : (
          <Typography.Paragraph type="secondary" role="status" aria-live="polite">
            Fill in the required fields to save.
          </Typography.Paragraph>
        )}
        {/* Two columns only at xxl (1600px and up); below that everything stacks, cleaners last. */}
        <Row gutter={[24, 0]}>
          <Col xs={24} xxl={15}>
            <Divider orientation="left" orientationMargin={0}>
              When and what
            </Divider>
            <JobWhenFields
              timeZone={timeZone}
              middle={
                <Form.Item
                  label="Company"
                  name="company_id"
                  rules={[{ required: true, message: 'Choose a company' }]}
                >
                  <Select {...companySelectProps} placeholder="Company" />
                </Form.Item>
              }
            />
            <JobRecurringFields />

            <Divider orientation="left" orientationMargin={0}>
              Client
            </Divider>
            <Row gutter={[24, 0]}>
              <ClientContactFields form={form} companyId={companyId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <Row gutter={[24, 0]}>
              <JobPropertyFields form={form} />
              <JobDetailFields />
              <JobPetsField />
              <JobNotesField />
            </Row>
          </Col>
          <Col xs={24} xxl={9}>
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              schedule={schedule}
              timeZone={isLoaded ? timeZone : undefined}
              extra={
                companyName ? (
                  <>
                    Cleaners who work for {companyName}. <PreferredMark /> marks the preferred
                    cleaners of the client
                  </>
                ) : (
                  'Choose a company first.'
                )
              }
            />
          </Col>
        </Row>
      </Form>
    </Create>
  )
}
