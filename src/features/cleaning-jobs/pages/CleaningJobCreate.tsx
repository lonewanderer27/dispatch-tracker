import { useRef } from 'react'
import { Create, useSelect } from '@refinedev/antd'
import {
  App,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Typography,
} from 'antd'
import { useNavigate } from 'react-router'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
import {
  dependentFieldsToClear,
  FIELD_COL,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { createJobErrorMessage } from '@/features/cleaning-jobs/utils/createJobError'
import { buildCreateJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { CleaningType, Company } from '@/types/db'

/** The most hours one job can be estimated at (the form and the database both enforce it). */
const MAX_HOURS = 24
/** The largest rate the database column (numeric(10,2)) can hold. */
const MAX_RATE = 99999999.99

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
  const { selectProps: cleaningTypeSelectProps } = useSelect<CleaningType>({
    resource: 'cleaning_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })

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
              void message.error(createJobErrorMessage(error))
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
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Date and time"
                  name="schedule"
                  extra={`Times are in ${timeZone}.`}
                  rules={[{ required: true, message: 'Choose the date and time' }]}
                >
                  <DatePicker
                    showTime={{ minuteStep: 15 }}
                    format="ddd D MMM YYYY, h:mm A"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Company"
                  name="company_id"
                  rules={[{ required: true, message: 'Choose a company' }]}
                >
                  <Select {...companySelectProps} placeholder="Company" />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Cleaning type"
                  name="cleaning_type_ids"
                  rules={[{ required: true, message: 'Choose at least one cleaning type' }]}
                >
                  <Select
                    {...cleaningTypeSelectProps}
                    mode="multiple"
                    placeholder="Cleaning type"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Client
            </Divider>
            <Row gutter={[24, 0]}>
              <ClientContactPropertyFields form={form} companyId={companyId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Estimated hours"
                  name="est_hours"
                  extra={`Whole hours, from 1 to ${String(MAX_HOURS)}.`}
                  rules={[
                    {
                      required: true,
                      type: 'number',
                      min: 1,
                      max: MAX_HOURS,
                      message: `Enter a whole number of hours from 1 to ${String(MAX_HOURS)}`,
                    },
                  ]}
                >
                  <InputNumber min={1} max={MAX_HOURS} precision={0} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Rate (CAD)"
                  name="rate"
                  rules={[
                    {
                      required: true,
                      type: 'number',
                      min: 0,
                      max: MAX_RATE,
                      message: 'Enter a rate from 0 to 99,999,999.99',
                    },
                  ]}
                >
                  <InputNumber
                    min={0}
                    max={MAX_RATE}
                    precision={2}
                    prefix="$"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  label="Notes"
                  name="notes"
                  rules={[{ max: 2000, message: 'Keep it under 2000 characters' }]}
                >
                  <Input.TextArea rows={3} placeholder="Optional" />
                </Form.Item>
              </Col>
            </Row>
          </Col>
          <Col xs={24} xxl={9}>
            <Divider orientation="left" orientationMargin={0}>
              Cleaners (optional)
            </Divider>
            <Row gutter={[24, 0]}>
              <Col span={24}>
                <Form.Item
                  label="Assign cleaners"
                  name="cleaner_ids"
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
                >
                  <CleanerAssignment companyId={companyId} clientId={clientId} />
                </Form.Item>
              </Col>
            </Row>
          </Col>
        </Row>
      </Form>
    </Create>
  )
}
