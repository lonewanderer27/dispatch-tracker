import { EditOutlined, MinusCircleOutlined, PlusOutlined, PrinterOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { useList, useWarnAboutChange } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Flex,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { issueInvoice } from '@/features/invoices/api/issueInvoice'
import { renderInvoice, type RenderDraft } from '@/features/invoices/api/renderInvoice'
import { saveInvoice } from '@/features/invoices/api/saveInvoice'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'
import { useClientJobContact } from '@/features/invoices/hooks/useClientJobContact'
import { useDebouncedValue } from '@/features/invoices/hooks/useDebouncedValue'
import { useInvoiceJobOptions } from '@/features/invoices/hooks/useInvoiceJobOptions'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import {
  DEFAULT_INVOICE_NOTES,
  DEFAULT_INVOICE_TERMS,
  toDraft,
  toSaveInput,
  type InvoiceFormValues,
  type InvoiceLineValues,
} from '@/features/invoices/utils/invoiceForm'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { variantLabel } from '@/features/invoices/utils/invoiceVariants'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { formatCad } from '@/features/invoices/utils/invoiceFormat'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { useUserCompany } from '@/shared/auth/useUserCompany'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { DRAFT_STATUS_ID, invoiceStatus } from '@/shared/invoice-check/invoiceStatus'
import { jobInvoiceLineDescription } from '@/shared/invoice-prefill/invoicePrefill'
import { supabase } from '@/shared/supabase'
import { formatSchedule, scheduleIsoDate } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Client, Company } from '@/types/db'

/** How long typing must pause before the preview is rendered again. */
const PREVIEW_DELAY_MS = 400

/** Shown after Save: the print dialog may have been cancelled, and nobody can tell. */
export const SAVED_AND_PRINTED =
  'Invoice saved. Use Print / Save as PDF on the invoice page to print it again.'

type SaveMode = 'draft' | 'issue'
type LineColumnsMode = 'qty' | 'hours' | 'both'

function lineColumnsMode(showQty: boolean, showHours: boolean): LineColumnsMode {
  if (showQty && showHours) return 'both'
  return showHours ? 'hours' : 'qty'
}

interface Props {
  /** null for a new invoice. */
  invoiceId: string | null
  /** The saved invoice's number when editing, so the preview shows it; omitted for a new one. */
  invoiceNumber?: string
  /** The draft's updated_at exactly as loaded (compare-and-set, 0019); null for a new invoice. */
  expectedUpdatedAt: string | null
  initialValues: InvoiceFormValues
  /** Draft invoice IDs to void atomically when saving this new invoice. */
  replaceDraftIds?: string[] | null
  /** Optional draft invoice numbers matching `replaceDraftIds` for the banner. */
  replaceDraftNumbers?: string[] | null
}

// Form rules: each resolves when the value is fine and rejects with the message to show.
function check(ok: boolean, text: string): Promise<void> {
  return ok ? Promise.resolve() : Promise.reject(new Error(text))
}

function aboveZero(_rule: unknown, value: number | null | undefined) {
  return check(value == null || value > 0, 'Above 0')
}

function notNegative(_rule: unknown, value: number | null | undefined) {
  return check(value == null || value >= 0, '0 or more')
}

function atLeastOneLine(_rule: unknown, lines: InvoiceLineValues[] | undefined) {
  return check(lines !== undefined && lines.length > 0, 'Add at least one item')
}

/**
 * The invoice form of the Create and Edit pages. Left: who issues it (The Tidy Team by default)
 * and their billing details, who is billed (a client or a company), the style, the dates, the
 * lines, the notes and the terms and conditions. Right: the live preview, rendered by render-invoice
 * from the form (the browser computes no money). "Save as draft" saves; "Save" saves, sends (Draft
 * to Sent) and opens the print dialog. Leaving with unsaved changes asks first.
 */
export function InvoiceForm({
  invoiceId,
  invoiceNumber,
  expectedUpdatedAt,
  initialValues,
  replaceDraftIds = null,
  replaceDraftNumbers = null,
}: Props) {
  const [form] = Form.useForm<InvoiceFormValues>()
  const prevBillToRef = useRef({
    clientId: initialValues.client_id,
    companyId: initialValues.bill_to_company_id,
  })
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { warnWhen, setWarnWhen } = useWarnAboutChange()
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState<SaveMode | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)

  // Undefined on the first render, before the form is connected.
  const values = Form.useWatch((all: InvoiceFormValues) => all, form) as
    InvoiceFormValues | undefined
  const issuerId = values?.issued_by_company_id ?? initialValues.issued_by_company_id
  const billToKind = values?.bill_to_kind ?? initialValues.bill_to_kind

  const { result: companyResult } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const companies = companyResult.data
  const issuerOptions = companies.map((company) => ({ value: company.id, label: company.name }))
  // A company never bills itself (invoices_bill_to_not_issuer).
  const billToCompanyOptions = issuerOptions.filter((option) => option.value !== issuerId)
  const { selectProps: clientSelectProps } = useSelect<Client>({
    resource: 'clients',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    defaultValue: initialValues.client_id,
    onSearch: (text) => [{ field: 'name', operator: 'contains', value: text }],
  })

  const billToCompanyId =
    billToKind === 'company'
      ? (values?.bill_to_company_id ?? initialValues.bill_to_company_id)
      : undefined
  const templates = useIssuerTemplates(issuerId, billToCompanyId)
  const billing = useBillingDetails(issuerId)
  const billToBilling = useBillingDetails(billToCompanyId)
  const billedClientId =
    billToKind === 'client' ? (values?.client_id ?? initialValues.client_id) : undefined
  const clientJob = useClientJobContact(billedClientId)
  const { timeZone } = usePreferredTimeZone()
  const selectedJobIds = values?.cleaning_job_ids ?? initialValues.cleaning_job_ids ?? []
  const jobOptions = useInvoiceJobOptions(
    billToKind,
    billedClientId,
    billToCompanyId,
    selectedJobIds,
  )
  const jobSelectOptions = (jobOptions.data ?? []).map((job) => {
    const existing = job.existing_invoice
    const isLocked =
      existing !== null &&
      existing.status_id !== DRAFT_STATUS_ID &&
      !selectedJobIds.includes(job.id)
    return {
      value: job.id,
      label: `${formatSchedule(job.schedule, timeZone)}${job.client_name ? ` — ${job.client_name}` : ''} (${formatCad(job.total_rate)})`,
      disabled: isLocked,
      job,
    }
  })

  const syncItemsFromJobs = () => {
    const selectedJobs = (jobOptions.data ?? []).filter((job) => selectedJobIds.includes(job.id))
    if (selectedJobs.length === 0) return
    form.setFieldValue(
      'lines',
      selectedJobs.map((job) => ({
        description: jobInvoiceLineDescription(job),
        service_date: dayjs(scheduleIsoDate(job.schedule, timeZone)),
        customer_name: job.client_name ?? '',
        service_address: job.address ?? '',
        quantity: 1,
        hours: job.effective_hours ?? null,
        // cleaning_jobs.total_rate seeds the invoice line's initial Rate (unit_price), which stays
        // labeled "Rate" on invoices (flat rate when Columns=Qty, hourly rate when Columns=Hours).
        unit_price: job.total_rate,
      })),
    )
    setDirty(true)
  }

  const applyColumns = (nextShowQty: boolean, nextShowHours: boolean) => {
    const currentLines = (form.getFieldValue('lines') as InvoiceLineValues[] | undefined) ?? []
    const updatedLines = nextShowQty
      ? currentLines.map((line) => ({
          ...line,
          quantity: line.quantity ?? 1,
        }))
      : currentLines
    form.setFieldsValue({
      show_qty: nextShowQty,
      show_hours: nextShowHours,
      ...(nextShowQty ? { lines: updatedLines } : {}),
    })
  }

  // A new invoice is issued by the signed-in user's company (profiles.company_id), falling back to
  // the company marked default = true only once the profile has loaded with no company assigned.
  const { companyId: profileCompanyId, isLoaded: profileCompanyLoaded } = useUserCompany()
  const fallbackIssuerId = companies.find((company) => company.default)?.id
  const defaultIssuerId = profileCompanyLoaded
    ? profileCompanyId && companies.some((company) => company.id === profileCompanyId)
      ? profileCompanyId
      : fallbackIssuerId
    : undefined
  useEffect(() => {
    if (defaultIssuerId && !form.getFieldValue('issued_by_company_id')) {
      form.setFieldValue('issued_by_company_id', defaultIssuerId)
    }
  }, [form, defaultIssuerId])

  // Tracks which bill_to_company_id and template id we last aligned defaults with.
  const appliedBillToRef = useRef<string | undefined>(initialValues.bill_to_company_id)
  const appliedTemplateIdRef = useRef<string | null | undefined>(
    invoiceId === null ? null : undefined,
  )

  // Keep variant aligned with the issuer's templates and any matching company_billed_to_id override.
  useEffect(() => {
    const available = templates.data
    if (!available) return

    const matching = billToCompanyId
      ? available.find((template) => template.company_billed_to_id === billToCompanyId)
      : undefined
    const current = form.getFieldValue('variant') as string | undefined
    const currentValid = current !== undefined && available.some((t) => t.variant === current)
    const billToChanged = appliedBillToRef.current !== billToCompanyId

    let nextVariant = current
    if (!currentValid) {
      nextVariant = matching?.variant ?? available[0]?.variant
      form.setFieldValue('variant', nextVariant)
    } else if (billToChanged) {
      if (matching) {
        nextVariant = matching.variant
        form.setFieldValue('variant', nextVariant)
      } else if (appliedBillToRef.current !== undefined) {
        nextVariant = available[0]?.variant
        form.setFieldValue('variant', nextVariant)
      }
    }

    appliedBillToRef.current = billToCompanyId

    const selected = available.find((template) => template.variant === nextVariant)
    if (selected) {
      if (appliedTemplateIdRef.current === undefined) {
        // Initial load of an existing draft: preserve its saved show_qty / show_hours.
        appliedTemplateIdRef.current = selected.id
      } else if (appliedTemplateIdRef.current !== selected.id) {
        appliedTemplateIdRef.current = selected.id
        applyColumns(selected.default_show_qty, selected.default_show_hours)
      }
    }

    if (invoiceId === null) {
      const usesBilledToTemplate = Boolean(selected?.company_billed_to_id)
      const notes = form.getFieldValue('notes') as string | undefined
      const terms = form.getFieldValue('terms_and_conditions') as string | undefined
      if (usesBilledToTemplate) {
        if (notes === DEFAULT_INVOICE_NOTES) form.setFieldValue('notes', '')
        if (terms === DEFAULT_INVOICE_TERMS) form.setFieldValue('terms_and_conditions', '')
      } else {
        if (notes === '') form.setFieldValue('notes', DEFAULT_INVOICE_NOTES)
        if (terms === '') form.setFieldValue('terms_and_conditions', DEFAULT_INVOICE_TERMS)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applyColumns reads/writes the stable form instance
  }, [form, templates.data, billToCompanyId, invoiceId])

  const showQty = values?.show_qty ?? initialValues.show_qty
  const showHours = values?.show_hours ?? initialValues.show_hours
  const columnsMode = lineColumnsMode(showQty, showHours)

  // The preview follows the form, once typing pauses.
  const draftKey = JSON.stringify(toDraft(values, invoiceNumber))
  const debouncedKey = useDebouncedValue(draftKey, PREVIEW_DELAY_MS)
  const previewBody = useMemo(() => {
    const draft = JSON.parse(debouncedKey) as RenderDraft | null
    return draft ? { draft } : null
  }, [debouncedKey])
  const preview = useRenderedInvoice(previewBody)

  // Leaving the page with unsaved changes asks first (Refine's UnsavedChangesNotifier in App.tsx).
  useEffect(() => {
    setWarnWhen(dirty)
  }, [dirty, setWarnWhen])
  // After a save, leave only once the warning is off, or the notifier would ask.
  useEffect(() => {
    if (leaveTo !== null && !warnWhen) void navigate(leaveTo)
  }, [leaveTo, warnWhen, navigate])

  const details = billing.data
  const issuerContactNo = companies.find((company) => company.id === issuerId)?.contact_no
  const billToDetails = billToBilling.data
  const billToContactNo = companies.find((company) => company.id === billToCompanyId)?.contact_no
  const clientJobContactNo = clientJob.data?.contactNo
  // Billed details still empty: the button under the picker opens the record to fill them in.
  const clientDetailsMissing =
    clientJob.isSuccess &&
    (!billingAddressSummary(clientJob.data.address) || !clientJobContactNo?.trim())
  const companyDetailsMissing =
    billToBilling.isSuccess &&
    (!billingAddressSummary(billToDetails) ||
      !billToDetails?.invoice_email?.trim() ||
      !billToContactNo?.trim())
  const missing = [
    details?.gst_percent == null ? 'a GST rate' : null,
    details?.invoice_email?.trim() ? null : 'an invoice email',
  ].filter((part) => part !== null)
  const availableTemplates = templates.data ?? []
  const showStylePicker = availableTemplates.length > 1
  const noTemplates = templates.data?.length === 0
  const blocked =
    !issuerId ||
    billing.data === undefined ||
    missing.length > 0 ||
    templates.data === undefined ||
    noTemplates

  // Marks every invoice query stale without reloading the ones on this page: the Edit page must
  // not see its draft turn Sent before the form leaves. The next page loads fresh data.
  const leave = async (path: string) => {
    await queryClient.invalidateQueries({ queryKey: invoiceKeys.all, refetchType: 'none' })
    setLeaveTo(path)
  }

  const save = async (mode: SaveMode) => {
    try {
      await form.validateFields()
    } catch {
      return
    }
    const all = form.getFieldsValue(true) as InvoiceFormValues
    const template = templates.data?.find((row) => row.variant === all.variant)
    if (!template) return
    setSaving(mode)
    setSaveError(null)
    let savedId: string
    try {
      savedId = await saveInvoice(
        supabase,
        toSaveInput(all, {
          invoiceId,
          expectedUpdatedAt,
          templateId: template.id,
          replaceDraftIds,
        }),
      )
    } catch (error) {
      setSaveError(errorMessage(error, 'The invoice could not be saved'))
      setSaving(null)
      return
    }
    setDirty(false)
    if (mode === 'draft') {
      void message.success('Draft saved')
      await leave('/invoices')
      return
    }
    try {
      await issueInvoice(supabase, savedId)
    } catch (error) {
      void message.error(errorMessage(error, 'The invoice was saved as a draft but not sent'))
      await leave(`/invoices/show/${savedId}`)
      return
    }
    try {
      await printInvoiceHtml(await renderInvoice(supabase, { invoice_id: savedId }))
      void message.success(SAVED_AND_PRINTED)
    } catch (error) {
      void message.error(
        `Invoice saved and sent, but it could not be printed: ${errorMessage(error, 'unknown error')}. Use Print / Save as PDF on the invoice page.`,
      )
    }
    await leave(`/invoices/show/${savedId}`)
  }

  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} xl={11}>
        {replaceDraftIds && replaceDraftIds.length > 0 ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={
              replaceDraftNumbers && replaceDraftNumbers.length > 0
                ? `Saving this invoice will void existing draft ${replaceDraftNumbers.length === 1 ? 'invoice' : 'invoices'}: ${replaceDraftNumbers.join(', ')}.`
                : replaceDraftIds.length === 1
                  ? 'Saving this invoice will void the existing draft invoice.'
                  : `Saving this invoice will void ${String(replaceDraftIds.length)} existing draft invoices.`
            }
          />
        ) : null}
        <Form<InvoiceFormValues>
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onValuesChange={(changed: Partial<InvoiceFormValues>, allValues: InvoiceFormValues) => {
            const shouldClearJobs =
              'bill_to_kind' in changed ||
              ('client_id' in changed && prevBillToRef.current.clientId !== undefined) ||
              ('bill_to_company_id' in changed && prevBillToRef.current.companyId !== undefined)
            if (shouldClearJobs) {
              form.setFieldValue('cleaning_job_ids', [])
            }
            prevBillToRef.current = {
              clientId: allValues.client_id,
              companyId: allValues.bill_to_company_id,
            }
            setDirty(true)
          }}
        >
          <Form.Item
            name="issued_by_company_id"
            label="Issued by"
            rules={[{ required: true, message: 'Pick the issuing company' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={issuerOptions}
              onChange={(companyId: string) => {
                if (form.getFieldValue('bill_to_company_id') === companyId) {
                  form.setFieldValue('bill_to_company_id', undefined)
                }
              }}
            />
          </Form.Item>
          {details ? (
            <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
              {details.name?.trim() ? (
                <Descriptions.Item label="Billing name">{details.name}</Descriptions.Item>
              ) : null}
              <Descriptions.Item label="Address">
                {billingAddressSummary(details) ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Invoice email">
                {details.invoice_email ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Contact number">
                {issuerContactNo?.trim() ? issuerContactNo : 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="GST rate">
                {details.gst_percent == null ? 'Not set' : `${String(details.gst_percent)}%`}
              </Descriptions.Item>
            </Descriptions>
          ) : null}
          {issuerId && billing.isSuccess && missing.length > 0 ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message={`The issuing company needs ${missing.join(' and ')} before an invoice can be saved.`}
              description="Add them on the company's page (Companies, Edit)."
            />
          ) : null}

          <Flex gap={16} wrap>
            <Form.Item name="bill_to_kind" label="Bill to">
              <Radio.Group
                optionType="button"
                options={[
                  { value: 'client', label: 'Client' },
                  { value: 'company', label: 'Company' },
                ]}
              />
            </Form.Item>
            {billToKind === 'client' ? (
              <Form.Item
                name="client_id"
                label="Client"
                style={{ flex: 1, minWidth: 220 }}
                rules={[{ required: true, message: 'Pick who is billed' }]}
              >
                <Select {...clientSelectProps} showSearch placeholder="Search clients" />
              </Form.Item>
            ) : (
              <Form.Item
                name="bill_to_company_id"
                label="Company"
                style={{ flex: 1, minWidth: 220 }}
                rules={[{ required: true, message: 'Pick who is billed' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Pick a company"
                  options={billToCompanyOptions}
                />
              </Form.Item>
            )}
          </Flex>
          {billToKind === 'client' && billedClientId && clientJob.isSuccess ? (
            <Descriptions
              size="small"
              column={1}
              style={{ marginBottom: 16 }}
              aria-label="Billed client details"
            >
              <Descriptions.Item label="Billed address">
                {billingAddressSummary(clientJob.data.address) ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Billed contact number">
                {clientJobContactNo?.trim() ? clientJobContactNo : 'Not set'}
              </Descriptions.Item>
            </Descriptions>
          ) : null}
          {billToKind === 'company' && billToCompanyId ? (
            <Descriptions
              size="small"
              column={1}
              style={{ marginBottom: 16 }}
              aria-label="Billed company details"
            >
              <Descriptions.Item label="Billed address">
                {billingAddressSummary(billToDetails) ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Billed invoice email">
                {billToDetails?.invoice_email?.trim() ? billToDetails.invoice_email : 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Billed contact number">
                {billToContactNo?.trim() ? billToContactNo : 'Not set'}
              </Descriptions.Item>
            </Descriptions>
          ) : null}

          {billToKind === 'client' && billedClientId && clientDetailsMissing ? (
            <Button
              type="link"
              icon={<EditOutlined />}
              style={{ paddingLeft: 0, marginBottom: 16 }}
              onClick={() => void navigate(`/clients/edit/${billedClientId}`)}
            >
              Update client details here
            </Button>
          ) : null}
          {billToKind === 'company' && billToCompanyId && companyDetailsMissing ? (
            <Button
              type="link"
              icon={<EditOutlined />}
              style={{ paddingLeft: 0, marginBottom: 16 }}
              onClick={() => void navigate(`/companies/edit/${billToCompanyId}`)}
            >
              Update company details here
            </Button>
          ) : null}

          <Form.Item
            name="cleaning_job_ids"
            label="Cleaning jobs"
            extra={
              selectedJobIds.length > 0 && (jobOptions.data ?? []).length > 0 ? (
                <Button
                  type="link"
                  size="small"
                  style={{ paddingLeft: 0 }}
                  onClick={syncItemsFromJobs}
                >
                  Sync items from selected jobs
                </Button>
              ) : null
            }
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Link Done cleaning jobs (optional)"
              loading={jobOptions.isLoading}
              options={jobSelectOptions}
              optionRender={(option) => {
                const job = (option.data as { job?: (typeof jobSelectOptions)[number]['job'] }).job
                if (!job) return option.label
                const work = jobInvoiceLineDescription(job)
                return (
                  <Flex justify="space-between" align="center" gap={8}>
                    <Flex vertical style={{ minWidth: 0 }}>
                      <Typography.Text ellipsis>{option.label}</Typography.Text>
                      {work ? (
                        <Typography.Text type="secondary" ellipsis style={{ fontSize: 12 }}>
                          {work}
                        </Typography.Text>
                      ) : null}
                    </Flex>
                    {job.existing_invoice ? (
                      <ColorMotifTag motif={invoiceStatus(job.existing_invoice.status_id)?.motif}>
                        {`${job.existing_invoice.invoice_number} (${job.existing_invoice.status_name})`}
                      </ColorMotifTag>
                    ) : null}
                  </Flex>
                )
              }}
            />
          </Form.Item>

          <Flex gap={16} wrap>
            {showStylePicker ? (
              <Form.Item
                name="variant"
                label="Style"
                style={{ flex: 1, minWidth: 180 }}
                rules={[{ required: true, message: 'Pick a style' }]}
              >
                <Select
                  loading={templates.isLoading}
                  options={availableTemplates.map((template) => ({
                    value: template.variant,
                    label: variantLabel(template.variant),
                  }))}
                  onChange={(variantValue: string) => {
                    const selected = availableTemplates.find((t) => t.variant === variantValue)
                    if (selected) {
                      appliedTemplateIdRef.current = selected.id
                      applyColumns(selected.default_show_qty, selected.default_show_hours)
                    }
                    if (invoiceId !== null) return
                    const notes = form.getFieldValue('notes') as string | undefined
                    const terms = form.getFieldValue('terms_and_conditions') as string | undefined
                    if (selected?.company_billed_to_id) {
                      if (notes === DEFAULT_INVOICE_NOTES) form.setFieldValue('notes', '')
                      if (terms === DEFAULT_INVOICE_TERMS) {
                        form.setFieldValue('terms_and_conditions', '')
                      }
                    } else {
                      if (notes === '') form.setFieldValue('notes', DEFAULT_INVOICE_NOTES)
                      if (terms === '')
                        form.setFieldValue('terms_and_conditions', DEFAULT_INVOICE_TERMS)
                    }
                  }}
                />
              </Form.Item>
            ) : (
              <Form.Item
                name="variant"
                hidden
                rules={[{ required: true, message: 'Pick a style' }]}
              >
                <Input />
              </Form.Item>
            )}
            <Form.Item
              name="invoice_date"
              label="Invoice date"
              rules={[{ required: true, message: 'Pick the invoice date' }]}
            >
              <DatePicker allowClear={false} />
            </Form.Item>
            <Form.Item
              name="due_date"
              label="Due date"
              dependencies={['invoice_date']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_rule, due: Dayjs | null | undefined) => {
                    const invoiceDate = getFieldValue('invoice_date') as Dayjs | undefined
                    return check(
                      !due || !invoiceDate || !due.isBefore(invoiceDate, 'day'),
                      'On or after the invoice date',
                    )
                  },
                }),
              ]}
            >
              <DatePicker />
            </Form.Item>
            <Form.Item name="tip" label="Tip (optional)" rules={[{ validator: notNegative }]}>
              <InputNumber
                aria-label="Tip"
                placeholder="0.00"
                prefix="$"
                min={0}
                step={0.01}
                precision={2}
                style={{ width: 120 }}
              />
            </Form.Item>
          </Flex>
          {noTemplates ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="The issuing company has no approved invoice template."
            />
          ) : null}

          <Form.Item name="show_qty" hidden valuePropName="checked">
            <Checkbox />
          </Form.Item>
          <Form.Item name="show_hours" hidden valuePropName="checked">
            <Checkbox />
          </Form.Item>

          <Flex justify="space-between" align="center" wrap gap={8}>
            <Typography.Text strong>Items</Typography.Text>
            <Flex align="center" gap={8}>
              <Typography.Text type="secondary" id="invoice-line-columns-label">
                Columns:
              </Typography.Text>
              <Radio.Group
                aria-labelledby="invoice-line-columns-label"
                optionType="button"
                size="small"
                value={columnsMode}
                onChange={(event) => {
                  const next = event.target.value as LineColumnsMode
                  applyColumns(next !== 'hours', next !== 'qty')
                  setDirty(true)
                }}
                options={[
                  { value: 'qty', label: 'Qty' },
                  { value: 'hours', label: 'Hours' },
                  { value: 'both', label: 'Qty & Hours' },
                ]}
              />
            </Flex>
          </Flex>
          <Form.List name="lines" rules={[{ validator: atLeastOneLine }]}>
            {(fields, { add, remove }, { errors }) => (
              <div style={{ marginTop: 8 }}>
                {fields.map((field, index) => (
                  <div
                    key={field.key}
                    style={{
                      border: '1px solid #f0f0f0',
                      borderRadius: 6,
                      padding: '10px 10px 0',
                      marginBottom: 10,
                    }}
                  >
                    <Flex gap={8} wrap align="start">
                      <Form.Item
                        name={[field.name, 'service_date']}
                        label="Service date"
                        style={{ width: 140 }}
                      >
                        <DatePicker
                          aria-label={`Item ${String(index + 1)} service date`}
                          placeholder="Date"
                          style={{ width: '100%' }}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'customer_name']}
                        label="Customer"
                        style={{ flex: 1, minWidth: 140 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} customer`}
                          placeholder="Customer"
                          maxLength={200}
                        />
                      </Form.Item>
                      {showQty ? (
                        <Form.Item
                          name={[field.name, 'quantity']}
                          label="Qty"
                          rules={[
                            { required: true, message: 'Quantity' },
                            { validator: aboveZero },
                          ]}
                        >
                          <InputNumber
                            aria-label={`Item ${String(index + 1)} quantity`}
                            placeholder="Qty"
                            min={0}
                            step={1}
                            style={{ width: 88 }}
                          />
                        </Form.Item>
                      ) : null}
                      {showHours ? (
                        <Form.Item
                          name={[field.name, 'hours']}
                          label="Hours"
                          rules={[{ required: true, message: 'Hours' }, { validator: aboveZero }]}
                        >
                          <InputNumber
                            aria-label={`Item ${String(index + 1)} hours`}
                            placeholder="Hours"
                            min={0}
                            step={1}
                            style={{ width: 92 }}
                          />
                        </Form.Item>
                      ) : null}
                      <Form.Item
                        name={[field.name, 'unit_price']}
                        label="Rate"
                        rules={[{ required: true, message: 'Price' }, { validator: notNegative }]}
                      >
                        <InputNumber
                          aria-label={`Item ${String(index + 1)} unit price`}
                          placeholder="Unit price"
                          prefix="$"
                          min={0}
                          step={0.01}
                          precision={2}
                          style={{ width: 118 }}
                        />
                      </Form.Item>
                      <Button
                        type="text"
                        aria-label={`Remove item ${String(index + 1)}`}
                        icon={<MinusCircleOutlined />}
                        style={{ marginTop: 30 }}
                        // An invoice always keeps at least one item.
                        disabled={fields.length <= 1}
                        onClick={() => {
                          remove(field.name)
                        }}
                      />
                    </Flex>
                    <Flex gap={8} wrap align="start">
                      <Form.Item
                        name={[field.name, 'service_address']}
                        label="Service address"
                        style={{ flex: 1, minWidth: 180 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} service address`}
                          placeholder="Service address"
                          maxLength={500}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'description']}
                        label="Description"
                        dependencies={[
                          ['lines', field.name, 'service_date'],
                          ['lines', field.name, 'customer_name'],
                          ['lines', field.name, 'service_address'],
                        ]}
                        rules={[
                          ({ getFieldValue }) => ({
                            validator: (_rule, value: string | undefined) => {
                              const line = getFieldValue(['lines', field.name]) as
                                InvoiceLineValues | undefined
                              const hasText =
                                (value?.trim() ?? '') !== '' ||
                                line?.service_date != null ||
                                (line?.customer_name?.trim() ?? '') !== '' ||
                                (line?.service_address?.trim() ?? '') !== ''
                              return check(hasText, 'Describe the item')
                            },
                          }),
                        ]}
                        style={{ flex: 1, minWidth: 180 }}
                      >
                        <Input
                          aria-label={`Item ${String(index + 1)} description`}
                          placeholder="Description"
                          maxLength={500}
                        />
                      </Form.Item>
                    </Flex>
                  </div>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      add({
                        description: '',
                        service_date: null,
                        customer_name: '',
                        service_address: '',
                        quantity: 1,
                        hours: null,
                        unit_price: null,
                      })
                    }}
                  >
                    Add item
                  </Button>
                  <Form.ErrorList errors={errors} />
                </Form.Item>
              </div>
            )}
          </Form.List>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="notes" label="Notes">
                <Input.TextArea rows={3} maxLength={2000} placeholder="Shown on the invoice" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="terms_and_conditions" label="Terms and conditions">
                <Input.TextArea rows={3} maxLength={2000} placeholder="Shown on the invoice" />
              </Form.Item>
            </Col>
          </Row>

          {saveError ? (
            <Alert type="error" showIcon message={saveError} style={{ marginBottom: 16 }} />
          ) : null}
          <Space wrap>
            <Button
              disabled={blocked || saving !== null}
              loading={saving === 'draft'}
              onClick={() => void save('draft')}
            >
              Save as draft
            </Button>
            <Button
              type="primary"
              icon={<PrinterOutlined />}
              disabled={blocked || saving !== null}
              loading={saving === 'issue'}
              onClick={() => void save('issue')}
            >
              Save
            </Button>
          </Space>
          <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
            Save sends the invoice (it can no longer be edited) and opens the print dialog, where
            you can pick Save as PDF.
          </Typography.Paragraph>
        </Form>
      </Col>
      <Col xs={24} xl={13}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          Preview
        </Typography.Title>
        <InvoiceFrame
          title="Invoice preview"
          html={preview.data}
          loading={preview.isFetching}
          error={preview.error}
          emptyText="Pick who is billed and fill in an item to see the invoice."
        />
      </Col>
    </Row>
  )
}
