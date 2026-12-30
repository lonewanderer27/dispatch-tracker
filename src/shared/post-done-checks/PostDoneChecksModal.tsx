import { FileTextOutlined } from '@ant-design/icons'
import { Button, Flex, Modal, Space, Steps, Tag, Typography, theme } from 'antd'
import { useState } from 'react'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { appendReplaceDraftsParams } from '@/shared/invoice-check/replaceDraftsUrl'
import { PostDoneInvoiceStep } from '@/shared/post-done-checks/PostDoneInvoiceStep'
import type { PostDoneCheckState } from '@/shared/post-done-checks/postDoneTypes'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface PostDoneChecksModalProps {
  state: PostDoneCheckState | null
  timeZone: string
  canSchedule: boolean
  invoiceUrl: string | null
  onDismiss: () => void
  onNavigateToInvoice: (url: string) => void
  onEditNextJobNavigate: () => void
}

interface BodyProps extends Omit<PostDoneChecksModalProps, 'state'> {
  state: PostDoneCheckState
}

function PostDoneChecksBody({
  state,
  timeZone,
  canSchedule,
  invoiceUrl,
  onDismiss,
  onNavigateToInvoice,
  onEditNextJobNavigate,
}: BodyProps) {
  const { token } = theme.useToken()
  const [stepIndex, setStepIndex] = useState(0)
  const [wantsInvoice, setWantsInvoice] = useState(false)
  const [scheduledJobId, setScheduledJobId] = useState<string | null>(null)

  const { job, existingInvoices, steps } = state
  const activeStep = steps[stepIndex] ?? steps[0]
  const hasScheduleStep = steps.includes('schedule')

  const resolvedInvoiceUrl =
    invoiceUrl !== null
      ? existingInvoices.length > 0
        ? appendReplaceDraftsParams(invoiceUrl, existingInvoices)
        : invoiceUrl
      : null

  const stepItems = steps.map((stepKey, index) => {
    const isCurrent = index === stepIndex
    const isDone =
      (stepKey === 'invoice' && index < stepIndex) ||
      (stepKey === 'schedule' && scheduledJobId !== null)
    return {
      title: stepKey === 'invoice' ? 'Generate invoice' : 'Schedule next clean',
      subTitle:
        stepKey === 'invoice' && index < stepIndex ? (
          <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
            {wantsInvoice ? 'Queued' : 'Skipped'}
          </Tag>
        ) : undefined,
      status: isDone ? ('finish' as const) : isCurrent ? ('process' as const) : ('wait' as const),
    }
  })

  return (
    <Flex vertical gap={16}>
      {steps.length > 1 ? (
        <Steps size="small" responsive={false} current={stepIndex} items={stepItems} />
      ) : null}

      <Flex
        vertical
        gap={4}
        style={{
          padding: '12px 14px',
          borderRadius: 8,
          background: token.colorFillQuaternary,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Flex justify="space-between" align="center" gap={8} wrap>
          <Typography.Text strong style={{ fontSize: 15 }}>
            {job.client_name ?? 'Cleaning job'}
          </Typography.Text>
          <Space size={8} align="center">
            <Typography.Text strong>{formatCad(job.total_rate)}</Typography.Text>
            {job.recurring ? (
              <ColorMotifTag motif={job.recurring.recurring_types.color_motif}>
                {job.recurring.recurring_types.name}
              </ColorMotifTag>
            ) : null}
          </Space>
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          {formatSchedule(job.schedule, timeZone)}
          {job.recurring?.effective_period
            ? ` · ${formatEffectivePeriod(job.recurring.effective_period)}`
            : ''}
        </Typography.Text>
      </Flex>

      {activeStep === 'invoice' ? (
        <PostDoneInvoiceStep
          existingInvoices={existingInvoices}
          hasNextStep={hasScheduleStep}
          onGenerate={() => {
            if (hasScheduleStep) {
              setWantsInvoice(true)
              setStepIndex(stepIndex + 1)
              return
            }
            if (resolvedInvoiceUrl) onNavigateToInvoice(resolvedInvoiceUrl)
          }}
          onSkip={() => {
            setWantsInvoice(false)
            if (hasScheduleStep) {
              setStepIndex(stepIndex + 1)
              return
            }
            onDismiss()
          }}
          onDismiss={onDismiss}
        />
      ) : null}

      {activeStep === 'schedule' && job.recurring ? (
        <Flex vertical gap={12}>
          {wantsInvoice && scheduledJobId === null ? (
            <Flex
              align="center"
              gap={10}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: token.colorFillQuaternary,
                border: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <FileTextOutlined style={{ color: token.colorTextSecondary, fontSize: 15 }} />
              <Typography.Text style={{ fontSize: 13 }}>
                Invoice creation is queued — you will be taken to the invoice form after this step.
              </Typography.Text>
            </Flex>
          ) : null}
          <ScheduleNextCleaningJob
            key={job.id}
            sourceJobId={job.id}
            sourceSchedule={job.schedule}
            clientName={job.client_name ?? undefined}
            recurringType={job.recurring.recurring_types}
            effectivePeriod={job.recurring.effective_period}
            nextCleaningJobId={scheduledJobId ?? job.recurring.next_cleaning_job_id}
            timeZone={timeZone}
            canSchedule={canSchedule}
            showSummary={false}
            onScheduled={(newJobId) => {
              setScheduledJobId(newJobId)
            }}
            onEditNavigate={onEditNextJobNavigate}
            secondaryAction={
              <>
                {stepIndex > 0 ? (
                  <Button
                    onClick={() => {
                      setStepIndex(stepIndex - 1)
                    }}
                  >
                    Back
                  </Button>
                ) : null}
                <Button onClick={onDismiss}>Dismiss</Button>
              </>
            }
            beforeSubmitAction={
              wantsInvoice && resolvedInvoiceUrl ? (
                <Button
                  onClick={() => {
                    onNavigateToInvoice(resolvedInvoiceUrl)
                  }}
                >
                  Skip & go to invoice
                </Button>
              ) : undefined
            }
            afterScheduledAction={
              <Flex justify="space-between" align="center" wrap gap={8}>
                {wantsInvoice ? <Button onClick={onDismiss}>Dismiss</Button> : <span />}
                <Space wrap>
                  {wantsInvoice && resolvedInvoiceUrl ? (
                    <Button
                      type="primary"
                      icon={<FileTextOutlined />}
                      onClick={() => {
                        onNavigateToInvoice(resolvedInvoiceUrl)
                      }}
                    >
                      Continue to invoice
                    </Button>
                  ) : (
                    <Button type="primary" onClick={onDismiss}>
                      Done
                    </Button>
                  )}
                </Space>
              </Flex>
            }
          />
        </Flex>
      ) : null}
    </Flex>
  )
}

/**
 * Multi-step post-Done checks modal with an Ant Design stepper:
 * 1. Optional invoice creation (with existing draft check).
 * 2. Optional next recurring cleaning job scheduling.
 * May be dismissed at any point.
 */
export function PostDoneChecksModal({
  state,
  timeZone,
  canSchedule,
  invoiceUrl,
  onDismiss,
  onNavigateToInvoice,
  onEditNextJobNavigate,
}: PostDoneChecksModalProps) {
  const showWideForDraftTable =
    state !== null && state.steps[0] === 'invoice' && state.existingInvoices.length > 0

  return (
    <Modal
      open={state !== null}
      width={showWideForDraftTable ? 760 : 560}
      title="Next Steps"
      footer={null}
      destroyOnHidden
      onCancel={onDismiss}
    >
      {state ? (
        <PostDoneChecksBody
          key={state.job.id}
          state={state}
          timeZone={timeZone}
          canSchedule={canSchedule}
          invoiceUrl={invoiceUrl}
          onDismiss={onDismiss}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={onEditNextJobNavigate}
        />
      ) : null}
    </Modal>
  )
}
