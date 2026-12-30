import { PrinterOutlined } from '@ant-design/icons'
import { Show } from '@refinedev/antd'
import { App, Button, Col, Descriptions, Flex, Row, Space, Typography } from 'antd'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { BillToKind } from '@/features/invoices/components/BillToKind'
import { BillToName } from '@/features/invoices/components/BillToName'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { InvoicePaymentsSection } from '@/features/invoices/components/InvoicePaymentsSection'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import { DEFAULT_INVOICE_NOTES, DEFAULT_INVOICE_TERMS } from '@/features/invoices/utils/invoiceForm'
import { DRAFT_STATUS_ID, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

/**
 * One invoice, read-only, for every role: its number, status, who is billed, who issued it and
 * its total, the notes and terms and conditions (or their defaults, as the template prints), the
 * payment for a Paid one, and the page as issued (render-invoice `{ invoice_id }`).
 * "Print / Save as PDF" is off for a Draft (it is not issued yet) and works in every other status. The status buttons are the list's (hidden for a
 * User). Viewing never changes the invoice.
 */
export function InvoiceShow() {
  const { id } = useParams()
  const { message } = App.useApp()
  const { timeZone } = usePreferredTimeZone()
  const { data: invoice, isLoading, error } = useInvoice(id)
  const paymentsQuery = useInvoicePayments(
    invoice && invoice.invoice_status_id !== DRAFT_STATUS_ID ? id : undefined,
  )
  const payments = paymentsQuery.data ?? []
  const paidAmount = invoice?.paid_amount ?? 0
  const rendered = useRenderedInvoice(id ? { invoice_id: id } : null)
  const [printing, setPrinting] = useState(false)
  const [showAllJobs, setShowAllJobs] = useState(false)

  if (!isLoading && (error || !invoice)) return <InvoiceNotFound error={error} />

  const html = rendered.data
  const print = async () => {
    if (html === undefined) return
    setPrinting(true)
    try {
      await printInvoiceHtml(html)
    } catch (printError) {
      void message.error(errorMessage(printError, 'The invoice could not be printed'))
    } finally {
      setPrinting(false)
    }
  }

  return (
    <Show
      title={invoice ? `Invoice ${invoice.invoice_number}` : 'Invoice'}
      isLoading={isLoading}
      canDelete={false}
      canEdit={false}
      headerButtons={() =>
        invoice ? (
          <Space wrap>
            <Button
              icon={<PrinterOutlined />}
              disabled={html === undefined || invoice.invoice_status_id === DRAFT_STATUS_ID}
              loading={printing}
              onClick={() => void print()}
            >
              Print / Save as PDF
            </Button>
            <InvoiceActions
              invoice={{
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                status_id: invoice.invoice_status_id,
                total: invoice.total,
                paid_amount: paidAmount,
              }}
              withLabels
              hideView
            />
          </Space>
        ) : null
      }
    >
      {invoice ? (
        <StatusStepper
          jobs={invoice.invoice_cleaning_jobs.flatMap((link) =>
            link.cleaning_jobs
              ? [
                  {
                    id: link.cleaning_jobs.id,
                    cleaning_status_id: link.cleaning_jobs.cleaning_status_id,
                    created_at: link.cleaning_jobs.created_at,
                  },
                ]
              : [],
          )}
          invoice={{
            id: invoice.id,
            status_id: invoice.invoice_status_id,
            paid_on: invoice.paid_on,
            paid_amount: invoice.paid_amount,
            total: invoice.total,
            invoice_date: invoice.invoice_date,
          }}
          timeZone={timeZone}
        />
      ) : null}
      <Row gutter={[24, 24]}>
        <Col xs={24} xl={11}>
          {invoice ? (
            <>
              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="Number">{invoice.invoice_number}</Descriptions.Item>
                <Descriptions.Item label="Status">
                  <InvoiceStatusTag statusId={invoice.invoice_status_id} />
                </Descriptions.Item>
                <Descriptions.Item label="Bill to">
                  {invoice.client_id && invoice.clients?.name ? (
                    <Link to={`/clients/show/${invoice.client_id}`}>
                      <BillToName name={invoice.clients.name} />
                    </Link>
                  ) : (
                    <BillToName name={invoice.clients?.name ?? invoice.bill_to_company?.name} />
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Client type">
                  <BillToKind kind={invoice.client_id ? 'client' : 'company'} />
                </Descriptions.Item>
                <Descriptions.Item label="Issued by">
                  {invoice.issuer?.name ?? '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Invoice date">
                  {formatInvoiceDate(invoice.invoice_date)}
                </Descriptions.Item>
                <Descriptions.Item label="Due date">
                  {formatInvoiceDate(invoice.due_date)}
                </Descriptions.Item>
                {invoice.show_hours ? (
                  <Descriptions.Item label="Total manpower hours">
                    {String(invoice.total_hours)}
                  </Descriptions.Item>
                ) : null}
                {invoice.tip > 0 ? (
                  <Descriptions.Item label="Tip">{formatCad(invoice.tip)}</Descriptions.Item>
                ) : null}
                <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
                <Descriptions.Item label="Cleaning jobs">
                  {invoice.invoice_cleaning_jobs.length === 0 ? (
                    '-'
                  ) : (
                    <Flex vertical gap={4} align="start">
                      {[...invoice.invoice_cleaning_jobs]
                        .sort((a, b) =>
                          (a.cleaning_jobs?.schedule ?? '').localeCompare(
                            b.cleaning_jobs?.schedule ?? '',
                          ),
                        )
                        .slice(0, showAllJobs ? undefined : 5)
                        .map((link) => {
                          const job = link.cleaning_jobs
                          const detail = invoice.client_id
                            ? job?.description?.trim()
                            : job?.clients?.name
                          const label = job
                            ? `${formatSchedule(job.schedule, timeZone)}${detail ? ` — ${detail}` : ''} (${formatCad(job.total_rate)})`
                            : link.cleaning_job_id
                          return (
                            <Link
                              key={link.cleaning_job_id}
                              to={`/cleaning-jobs/show/${link.cleaning_job_id}`}
                            >
                              {label}
                            </Link>
                          )
                        })}
                      {invoice.invoice_cleaning_jobs.length > 5 ? (
                        <Button
                          type="link"
                          size="small"
                          style={{ paddingLeft: 0 }}
                          onClick={() => {
                            setShowAllJobs((prev) => !prev)
                          }}
                        >
                          {showAllJobs
                            ? 'Show fewer'
                            : `Show all ${String(invoice.invoice_cleaning_jobs.length)} jobs`}
                        </Button>
                      ) : null}
                    </Flex>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Notes">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.notes?.trim()
                      ? invoice.notes
                      : invoice.invoice_templates?.company_billed_to_id
                        ? 'Template default'
                        : DEFAULT_INVOICE_NOTES}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="Terms and conditions">
                  <span style={{ whiteSpace: 'pre-line' }}>
                    {invoice.terms_and_conditions?.trim()
                      ? invoice.terms_and_conditions
                      : invoice.invoice_templates?.company_billed_to_id
                        ? 'Template default'
                        : DEFAULT_INVOICE_TERMS}
                  </span>
                </Descriptions.Item>
              </Descriptions>
              {invoice.invoice_status_id !== DRAFT_STATUS_ID ? (
                <InvoicePaymentsSection
                  invoice={{
                    id: invoice.id,
                    invoice_number: invoice.invoice_number,
                    invoice_status_id: invoice.invoice_status_id,
                    total: invoice.total,
                  }}
                  payments={payments}
                  isLoading={paymentsQuery.isLoading}
                />
              ) : null}
              {invoice.invoice_status_id === VOID_STATUS_ID ? (
                <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
                  Voided{invoice.void_reason ? `: ${invoice.void_reason}` : '.'}
                </Typography.Paragraph>
              ) : null}
            </>
          ) : null}
        </Col>
        <Col xs={24} xl={13}>
          <InvoiceFrame
            title="Invoice"
            html={html}
            loading={rendered.isFetching}
            error={rendered.error}
            emptyText="The invoice page is loading."
          />
        </Col>
      </Row>
    </Show>
  )
}
