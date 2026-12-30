import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider } from 'antd'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvoiceForm, SAVED_AND_PRINTED } from '@/features/invoices/components/InvoiceForm'
import {
  DEFAULT_INVOICE_NOTES,
  DEFAULT_INVOICE_TERMS,
  newInvoiceValues,
  type InvoiceFormValues,
} from '@/features/invoices/utils/invoiceForm'
import { RpcError } from '@/features/invoices/utils/rpcError'

vi.mock('@/shared/auth/useUserCompany', () => ({
  useUserCompany: () => ({ isLoaded: true, companyId: TIDY }),
}))

const {
  navigate,
  setWarnWhen,
  invalidateQueries,
  saveInvoice,
  issueInvoice,
  renderInvoice,
  printInvoiceHtml,
  useRenderedInvoice,
  messageSuccess,
  messageError,
} = vi.hoisted(() => ({
  navigate: vi.fn(),
  setWarnWhen: vi.fn(),
  invalidateQueries: vi.fn(),
  saveInvoice: vi.fn(),
  issueInvoice: vi.fn(),
  renderInvoice: vi.fn(),
  printInvoiceHtml: vi.fn(),
  useRenderedInvoice: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

// What the issuer's billing details and templates hooks return, set per test.
const loaded = vi.hoisted(() => {
  const state: {
    billing: unknown
    maidsBilling: unknown
    templates: unknown
    billedTemplates: Record<string, unknown> | undefined
    clientJob: unknown
  } = {
    clientJob: undefined,
    billing: undefined,
    maidsBilling: undefined,
    templates: undefined,
    billedTemplates: undefined,
  }
  return state
})

const TIDY = 'co-tidy'
const MAIDS = 'co-maids'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/saveInvoice', () => ({ saveInvoice }))
vi.mock('@/features/invoices/api/issueInvoice', () => ({ issueInvoice }))
vi.mock('@/features/invoices/api/renderInvoice', () => ({ renderInvoice }))
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
// The preview is asked for at once, so a test sees the draft without waiting for the pause.
vi.mock('@/features/invoices/hooks/useDebouncedValue', () => ({
  useDebouncedValue: (value: unknown) => value,
}))
vi.mock('@/features/invoices/hooks/useRenderedInvoice', () => ({
  useRenderedInvoice: (body: unknown) => useRenderedInvoice(body) as unknown,
}))
vi.mock('@/features/invoices/hooks/useBillingDetails', () => ({
  useBillingDetails: (companyId: string | undefined) => {
    const data = companyId === MAIDS ? loaded.maidsBilling : loaded.billing
    return { data, isSuccess: data !== undefined }
  },
}))
vi.mock('@/features/invoices/hooks/useClientJobContact', () => ({
  useClientJobContact: (clientId: string | undefined) => ({
    data: clientId ? loaded.clientJob : undefined,
    isSuccess: clientId !== undefined && loaded.clientJob !== undefined,
  }),
}))
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: (_issuerId: string | undefined, billToCompanyId: string | undefined) => ({
    data:
      billToCompanyId && loaded.billedTemplates?.[billToCompanyId]
        ? loaded.billedTemplates[billToCompanyId]
        : loaded.templates,
    isLoading: false,
  }),
}))
vi.mock('@/features/invoices/hooks/useInvoiceJobOptions', () => ({
  useInvoiceJobOptions: () => ({
    data: [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        total_rate: 120,
        effective_hours: 4,
        description: 'Deep clean',
        client_id: 'c1',
        client_name: 'Ellen Park',
        cleaning_types: [],
        existing_invoice: null,
      },
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        total_rate: 80,
        effective_hours: 2.5,
        description: 'Regular clean',
        client_id: 'c1',
        client_name: 'Ellen Park',
        cleaning_types: [],
        existing_invoice: null,
      },
    ],
    isLoading: false,
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({
    result: {
      data: [
        { id: MAIDS, name: 'Maids in Pink', contact_no: '780-555-0199' },
        { id: TIDY, name: 'The Tidy Team', contact_no: '403-555-0100' },
      ],
    },
  }),
  useWarnAboutChange: () => ({ warnWhen: false, setWarnWhen }),
}))
vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { value: 'c1', label: 'Ellen Park' },
        { value: 'c2', label: 'Xavier Ashby' },
      ],
    },
  }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
// The toasts come from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

const TIDY_BILLING = {
  company_id: TIDY,
  name: null as string | null,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
  gst_percent: 5,
  invoice_email: 'billing@tidyteam.example',
}

const MAIDS_BILLING = {
  ...TIDY_BILLING,
  company_id: MAIDS,
  address_line_1: '200 Second Ave',
  city: 'Edmonton',
  invoice_email: 'accounts@maidsinpink.example',
}

const TEMPLATES = [
  {
    id: 't-classic',
    variant: 'classic',
    version: 1,
    company_billed_to_id: null,
    default_show_qty: true,
    default_show_hours: false,
  },
]

const MAIDS_TEMPLATES = [
  {
    id: 't-mip',
    variant: 'classic',
    version: 1,
    company_billed_to_id: MAIDS,
    default_show_qty: false,
    default_show_hours: true,
  },
]

let user: ReturnType<typeof userEvent.setup>

function renderForm(
  props: Partial<{
    invoiceId: string | null
    expectedUpdatedAt: string | null
    initialValues: InvoiceFormValues
  }> = {},
) {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <InvoiceForm
        invoiceId={props.invoiceId ?? null}
        expectedUpdatedAt={props.expectedUpdatedAt ?? null}
        initialValues={props.initialValues ?? newInvoiceValues()}
      />
    </ConfigProvider>,
  )
}

/** Picks a client and fills the first line, the least a new invoice needs. */
async function fillMinimum() {
  await user.click(screen.getByRole('combobox', { name: 'Client' }))
  await user.click(await screen.findByTitle('Ellen Park'))
  fireEvent.change(screen.getByLabelText('Item 1 description'), {
    target: { value: 'Deep clean' },
  })
  await user.type(screen.getByLabelText('Item 1 unit price'), '120')
}

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  loaded.billing = TIDY_BILLING
  loaded.maidsBilling = MAIDS_BILLING
  loaded.templates = TEMPLATES
  loaded.billedTemplates = { [MAIDS]: MAIDS_TEMPLATES }
  loaded.clientJob = {
    contactNo: '403-555-0111',
    address: { ...TIDY_BILLING, address_line_1: '9 Elm St', city: 'Calgary' },
  }
  useRenderedInvoice.mockReturnValue({ data: undefined, isFetching: false, error: null })
  saveInvoice.mockResolvedValue('i-new')
  issueInvoice.mockResolvedValue(undefined)
  renderInvoice.mockResolvedValue('<title>TT-20261209-01</title>')
  printInvoiceHtml.mockResolvedValue(undefined)
})

describe('InvoiceForm', () => {
  it('is issued by The Tidy Team by default and shows its billing details and GST rate', async () => {
    renderForm()
    expect(await screen.findByText('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('billing@tidyteam.example')).toBeInTheDocument()
    expect(screen.getByText('5%')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Style' })).not.toBeInTheDocument()
  })

  it('shows the Style dropdown only when multiple templates are available for the applicable type', async () => {
    loaded.templates = [
      ...TEMPLATES,
      {
        id: 't-modern',
        variant: 'modern',
        version: 2,
        company_billed_to_id: null,
        default_show_qty: true,
        default_show_hours: false,
      },
    ]
    renderForm()
    expect(await screen.findByRole('combobox', { name: 'Style' })).toBeInTheDocument()
    expect(screen.getByText('Classic')).toBeInTheDocument()

    // Switching to Maids in Pink (1 template) hides the Style dropdown again.
    await user.click(screen.getByText('Company'))
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    await waitFor(() => {
      expect(screen.queryByRole('combobox', { name: 'Style' })).not.toBeInTheDocument()
    })
  })

  it("shows the issuing company's contact number, or Not set", () => {
    const { unmount } = renderForm()
    expect(screen.getByText('403-555-0100')).toBeInTheDocument()
    unmount()
    loaded.billing = undefined
    renderForm()
    expect(screen.queryByText('Contact number')).not.toBeInTheDocument()
  })

  it("shows the billed company's address, invoice email and contact number", async () => {
    renderForm()
    await user.click(screen.getByText('Company'))
    expect(screen.queryByText('Billed invoice email')).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    expect(screen.getByText('200 Second Ave, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('accounts@maidsinpink.example')).toBeInTheDocument()
    expect(screen.getByText('780-555-0199')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Update company details here/ })).toBeNull()
  })

  it("shows the billed client's job address and contact number, or Not set", async () => {
    renderForm()
    expect(screen.queryByText('Billed contact number')).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Client' }))
    await user.click(await screen.findByTitle('Ellen Park'))
    expect(screen.getByText('9 Elm St, Calgary, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('403-555-0111')).toBeInTheDocument()
    expect(screen.queryByText('Billed invoice email')).not.toBeInTheDocument()
  })

  it('shows Not set for a billed client without a job and still saves', async () => {
    loaded.clientJob = { contactNo: null, address: null }
    renderForm()
    await fillMinimum()
    expect(screen.getByText('Billed address').nextSibling).toHaveTextContent('Not set')
    expect(screen.getByText('Billed contact number').nextSibling).toHaveTextContent('Not set')
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /Update client details here/ }))
    expect(navigate).toHaveBeenCalledWith('/clients/edit/c1')
  })

  it('offers no update button once the billed client has an address and contact', async () => {
    renderForm()
    await user.click(screen.getByRole('combobox', { name: 'Client' }))
    await user.click(await screen.findByTitle('Ellen Park'))
    expect(screen.queryByRole('button', { name: /Update client details here/ })).toBeNull()
  })

  it('shows Not set for a billed company without them and still saves', async () => {
    loaded.maidsBilling = null
    renderForm()
    await user.click(screen.getByText('Company'))
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    expect(screen.getByText('Billed invoice email').nextSibling).toHaveTextContent('Not set')
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /Update company details here/ }))
    expect(navigate).toHaveBeenCalledWith(`/companies/edit/${MAIDS}`)
  })

  it('warns and blocks saving when the issuer has no GST rate or invoice email', () => {
    loaded.billing = { ...TIDY_BILLING, gst_percent: null, invoice_email: null }
    renderForm()
    expect(
      screen.getByText(
        'The issuing company needs a GST rate and an invoice email before an invoice can be saved.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^printer Save$/ })).toBeDisabled()
  })

  it('warns and blocks saving when the issuer has no approved template', () => {
    loaded.templates = []
    renderForm()
    expect(
      screen.getByText('The issuing company has no approved invoice template.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled()
  })

  it('previews the form as a draft once a client and a complete line are filled', async () => {
    renderForm()
    await fillMinimum()
    await waitFor(() => {
      expect(useRenderedInvoice).toHaveBeenLastCalledWith({
        draft: {
          issued_by_company_id: TIDY,
          client_id: 'c1',
          bill_to_company_id: null,
          variant: 'classic',
          invoice_date: dayjs().format('YYYY-MM-DD'),
          due_date: null,
          notes: DEFAULT_INVOICE_NOTES,
          terms_and_conditions: DEFAULT_INVOICE_TERMS,
          tip: 0,
          show_qty: true,
          show_hours: false,
          lines: [
            {
              description: 'Deep clean',
              service_date: null,
              customer_name: null,
              service_address: null,
              quantity: 1,
              hours: null,
              unit_price: 120,
            },
          ],
        },
      })
    })
  })

  it('shows the preview page and its error message', () => {
    useRenderedInvoice.mockReturnValue({
      data: '<p>Invoice</p>',
      isFetching: false,
      error: new Error('The issuing company has no GST rate set'),
    })
    renderForm()
    expect(screen.getByTitle('Invoice preview')).toHaveAttribute('srcdoc', '<p>Invoice</p>')
    expect(screen.getByText('The issuing company has no GST rate set')).toBeInTheDocument()
  })

  it('asks before leaving once something is typed', async () => {
    renderForm()
    expect(setWarnWhen).toHaveBeenLastCalledWith(false)
    await user.type(screen.getByLabelText('Notes'), 'Gate code 1234')
    expect(setWarnWhen).toHaveBeenLastCalledWith(true)
  })

  it('checks the form inline and saves nothing while it is incomplete', async () => {
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(await screen.findByText('Pick who is billed')).toBeInTheDocument()
    expect(await screen.findByText('Describe the item')).toBeInTheDocument()
    expect(await screen.findByText('Price')).toBeInTheDocument()
    expect(saveInvoice).not.toHaveBeenCalled()
  })

  it('always keeps at least one item', async () => {
    renderForm()
    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Add item/ }))
    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Remove item 2' }))
    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeDisabled()
    expect(screen.queryByLabelText('Item 2 description')).not.toBeInTheDocument()
  })

  it('saves a draft with the current template of the style and goes to the list', async () => {
    renderForm()
    await fillMinimum()
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices')
    })
    expect(saveInvoice).toHaveBeenCalledWith(
      {},
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        issuedByCompanyId: TIDY,
        clientId: 'c1',
        billToCompanyId: null,
        templateId: 't-classic',
        invoiceDate: dayjs().format('YYYY-MM-DD'),
        dueDate: null,
        notes: DEFAULT_INVOICE_NOTES,
        termsAndConditions: DEFAULT_INVOICE_TERMS,
        tip: 0,
        showQty: true,
        showHours: false,
        cleaningJobIds: [],
        replaceDraftIds: null,
        lines: [
          {
            description: 'Deep clean',
            service_date: null,
            customer_name: null,
            service_address: null,
            quantity: 1,
            hours: null,
            unit_price: 120,
          },
        ],
      },
    )
    expect(issueInvoice).not.toHaveBeenCalled()
    expect(printInvoiceHtml).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Draft saved')
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['invoices'], refetchType: 'none' })
  })

  it('bills a company other than the issuer', async () => {
    renderForm()
    await user.click(screen.getByText('Company'))
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    // The issuer is not offered: a company never bills itself.
    expect(document.querySelector('.ant-select-item-option[title="The Tidy Team"]')).toBeNull()
    await user.type(screen.getByLabelText('Item 1 description'), 'Subcontract')
    await user.type(screen.getByLabelText('Item 1 hours'), '2')
    await user.type(screen.getByLabelText('Item 1 unit price'), '50')
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ clientId: null, billToCompanyId: MAIDS }),
      )
    })
  })

  it('saves, sends and prints the saved invoice, then opens its page', async () => {
    renderForm()
    await fillMinimum()
    await user.click(screen.getByRole('button', { name: /^printer Save$/ }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices/show/i-new')
    })
    expect(issueInvoice).toHaveBeenCalledWith({}, 'i-new')
    expect(renderInvoice).toHaveBeenCalledWith({}, { invoice_id: 'i-new' })
    expect(printInvoiceHtml).toHaveBeenCalledWith('<title>TT-20261209-01</title>')
    expect(messageSuccess).toHaveBeenCalledWith(SAVED_AND_PRINTED)
  })

  it('keeps the invoice saved and opens its page when it cannot be sent', async () => {
    issueInvoice.mockRejectedValue(new RpcError('An invoice needs at least one line', '22023'))
    renderForm()
    await fillMinimum()
    await user.click(screen.getByRole('button', { name: /^printer Save$/ }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices/show/i-new')
    })
    expect(messageError).toHaveBeenCalledWith('An invoice needs at least one line')
    expect(printInvoiceHtml).not.toHaveBeenCalled()
  })

  it('shows a refused save in the form and stays on the page', async () => {
    saveInvoice.mockRejectedValue(
      new RpcError('That invoice was changed by someone else. Reload and try again.', '40001'),
    )
    renderForm()
    await fillMinimum()
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(
      await screen.findByText('That invoice was changed by someone else. Reload and try again.'),
    ).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('loads and allows editing linked cleaning jobs before saving', async () => {
    renderForm({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      initialValues: {
        ...newInvoiceValues(),
        issued_by_company_id: TIDY,
        client_id: 'c1',
        variant: 'classic',
        cleaning_job_ids: ['j1'],
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
    })
    await user.click(screen.getByRole('combobox', { name: 'Cleaning jobs' }))
    await user.click(await screen.findByTitle(/2 Dec 2026.*\(\$80\.00\)/))
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          invoiceId: 'i1',
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
  })

  it('keeps prefilled cleaning jobs when picking a billed company for the first time', async () => {
    renderForm({
      invoiceId: null,
      expectedUpdatedAt: null,
      initialValues: {
        ...newInvoiceValues(),
        issued_by_company_id: TIDY,
        bill_to_kind: 'company',
        cleaning_job_ids: ['j1', 'j2'],
        lines: [
          { description: 'Job 1', quantity: 1, hours: 3, unit_price: 120 },
          { description: 'Job 2', quantity: 1, hours: 2, unit_price: 80 },
        ],
      },
    })
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          cleaningJobIds: ['j1', 'j2'],
        }),
      )
    })
  })

  it('auto-selects a matching company_billed_to_id template and clears default notes/terms, then restores on switching back', async () => {
    loaded.templates = [
      ...TEMPLATES,
      {
        id: 't-modern',
        variant: 'modern',
        version: 2,
        company_billed_to_id: null,
        default_show_qty: true,
        default_show_hours: false,
      },
    ]
    renderForm()
    // User selects Modern first while on Client.
    await user.click(screen.getByRole('combobox', { name: 'Style' }))
    await user.click(await screen.findByTitle('Modern'))

    // Switching to Company -> Maids in Pink picks its matching company_billed_to_id template.
    await user.click(screen.getByText('Company'))
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    await user.type(screen.getByLabelText('Item 1 description'), 'Weekly clean')
    await user.type(screen.getByLabelText('Item 1 hours'), '6')
    await user.type(screen.getByLabelText('Item 1 unit price'), '180')
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          billToCompanyId: MAIDS,
          templateId: 't-mip',
          showQty: false,
          showHours: true,
          notes: null,
          termsAndConditions: null,
          lines: [
            expect.objectContaining({
              description: 'Weekly clean',
              quantity: null,
              hours: 6,
              unit_price: 180,
            }),
          ],
        }),
      )
    })
  })

  it('restores default notes and terms when switching from Maids in Pink back to Client', async () => {
    renderForm()
    await user.click(screen.getByText('Company'))
    await user.click(screen.getByRole('combobox', { name: 'Company' }))
    await user.click(await screen.findByTitle('Maids in Pink'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue('')
    })

    await user.click(screen.getByText('Client'))
    await waitFor(() => {
      expect(screen.getByLabelText('Notes')).toHaveValue(DEFAULT_INVOICE_NOTES)
      expect(screen.getByLabelText('Terms and conditions')).toHaveValue(DEFAULT_INVOICE_TERMS)
    })
  })

  it('shows the issuer billing name when company_billing_details.name is set', async () => {
    loaded.billing = { ...TIDY_BILLING, name: 'The Tidy Team Cleaning Inc.' }
    renderForm()
    expect(await screen.findByText('The Tidy Team Cleaning Inc.')).toBeInTheDocument()
  })

  it('forwards optional tip and per-line customer, address and hours without description', async () => {
    renderForm()
    await user.click(screen.getByRole('combobox', { name: 'Client' }))
    await user.click(await screen.findByTitle('Ellen Park'))
    await user.click(screen.getByText('Qty & Hours'))
    fireEvent.change(screen.getByLabelText('Item 1 customer'), {
      target: { value: 'Wren Whitcombe' },
    })
    fireEvent.change(screen.getByLabelText('Item 1 service address'), {
      target: { value: '42 Oak Ave' },
    })
    await user.type(screen.getByLabelText('Item 1 hours'), '4.5')
    await user.type(screen.getByLabelText('Item 1 unit price'), '30')
    await user.type(screen.getByLabelText('Tip'), '25')
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          tip: 25,
          showQty: true,
          showHours: true,
          lines: [
            expect.objectContaining({
              description: null,
              customer_name: 'Wren Whitcombe',
              service_address: '42 Oak Ave',
              quantity: 1,
              hours: 4.5,
              unit_price: 30,
            }),
          ],
        }),
      )
    })
  })

  it('preserves saved column toggles on Edit when loading an existing draft', async () => {
    renderForm({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      initialValues: {
        ...newInvoiceValues(),
        issued_by_company_id: TIDY,
        client_id: 'c1',
        variant: 'classic',
        show_qty: true,
        show_hours: true,
        lines: [{ description: 'Deep clean', quantity: 2, hours: 6, unit_price: 120 }],
      },
    })
    expect(screen.getByLabelText('Item 1 quantity')).toHaveValue('2')
    expect(screen.getByLabelText('Item 1 hours')).toHaveValue('6')
    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          showQty: true,
          showHours: true,
          lines: [expect.objectContaining({ quantity: 2, hours: 6 })],
        }),
      )
    })
  })
})
