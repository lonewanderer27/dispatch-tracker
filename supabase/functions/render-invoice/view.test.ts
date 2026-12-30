// Run with: deno test --allow-env --allow-net supabase/functions/render-invoice/
import { assertEquals, assertStringIncludes, assertThrows } from 'jsr:@std/assert@1'
import { renderInvoice, UnsafeTemplateError } from './render.ts'
import {
  buildView,
  formatAddress,
  formatDate,
  formatMoney,
  formatQuantity,
  hasUnescapedPlaceholder,
  type RenderInput,
} from './view.ts'

function input(overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    invoiceNumber: 'TT-20261201-01',
    invoiceDate: '2026-12-01',
    dueDate: '2026-12-15',
    notes: null,
    termsAndConditions: null,
    voided: false,
    issuer: {
      name: 'The Tidy Team',
      invoiceEmail: 'billing@tidyteam.test',
      contactNo: '403-555-0100',
      address: {
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P 1A1',
        country_code: 'CA',
      },
    },
    billTo: { name: 'Ellen Park', address: null, email: null, contactNo: null },
    gstPercent: 5,
    subtotal: 250.5,
    gstAmount: 12.53,
    total: 263.03,
    lines: [
      { description: 'Regular clean', quantity: 2, unit_price: 100, amount: 200 },
      { description: 'Oven <b>', quantity: 1.5, unit_price: 33.67, amount: 50.5 },
    ],
    assetsUrl: 'http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/abc',
    hasLogo: true,
    ...overrides,
  }
}

Deno.test('formatMoney prints Canadian dollars', () => {
  assertEquals(formatMoney(263.03), '$263.03')
  assertEquals(formatMoney(1234.5), '$1,234.50')
})

Deno.test('formatDate prints a long date without moving the day', () => {
  assertEquals(formatDate('2026-12-01'), 'December 1, 2026')
  assertEquals(formatDate('2026-01-31'), 'January 31, 2026')
})

Deno.test('formatQuantity drops trailing zeros', () => {
  assertEquals(formatQuantity(2), '2')
  assertEquals(formatQuantity(1.5), '1.5')
})

Deno.test('formatAddress joins the parts that are set', () => {
  assertEquals(formatAddress(null), '')
  assertEquals(formatAddress(input().issuer.address), '1 Main St, Calgary, AB, T2P 1A1, CA')
})

Deno.test('buildView formats the values and shows sections only when set', () => {
  const view = buildView(input())
  assertEquals(view.invoice_number, 'TT-20261201-01')
  assertEquals(view.company_billing_name, '')
  assertEquals(view.total_due, '$263.03')
  assertEquals(view.gst_percent, '5')
  assertEquals(view.tip, false)
  assertEquals(view.show_qty, true)
  assertEquals(view.show_hours, false)
  assertEquals(view.total_hours, '')
  assertEquals(view.notes, false)
  assertEquals(view.terms_and_conditions, false)
  assertEquals('paid' in view, false)
  assertEquals(view.voided, false)
  assertEquals(view.has_logo, true)
  assertEquals((view.lines as unknown[]).length, 2)
})

Deno.test('buildView sets company_billing_name only when issuer billingName is set', () => {
  const without = buildView(input())
  assertEquals(without.company_billing_name, '')
  const view = buildView(
    input({ issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' } }),
  )
  assertEquals(view.company_name, 'The Tidy Team')
  assertEquals(view.company_billing_name, 'The Tidy Team Cleaning Inc.')
})

Deno.test('buildView formats tip when positive and maps line service details and hours', () => {
  const view = buildView(
    input({
      tip: 20,
      total: 283.03,
      showQty: false,
      showHours: true,
      totalHours: 3.5,
      lines: [
        {
          description: null,
          service_date: '2026-12-01',
          customer_name: 'Ellen Park',
          service_address: '9 Elm St, Calgary, AB',
          quantity: null,
          hours: 3.5,
          unit_price: 30,
          amount: 105,
        },
      ],
    }),
  )
  assertEquals(view.tip, '$20.00')
  assertEquals(view.total_due, '$283.03')
  assertEquals(view.show_qty, false)
  assertEquals(view.show_hours, true)
  assertEquals(view.total_hours, '3.5')
  assertEquals((view.lines as Array<Record<string, string>>)[0], {
    position: '1',
    description: '',
    service_date: 'December 1, 2026',
    customer_name: 'Ellen Park',
    service_address: '9 Elm St, Calgary, AB',
    quantity: '',
    hours: '3.5',
    unit_price: '$30.00',
    amount: '$105.00',
  })
})

Deno.test('buildView supports separate quantity and hours when both are enabled', () => {
  const view = buildView(
    input({
      showQty: true,
      showHours: true,
      lines: [
        {
          description: 'Deep clean',
          quantity: 2,
          hours: 5.5,
          unit_price: 100,
          amount: 200,
        },
      ],
    }),
  )
  assertEquals(view.show_qty, true)
  assertEquals(view.show_hours, true)
  assertEquals(view.total_hours, '5.5')
  assertEquals((view.lines as Array<Record<string, string>>)[0], {
    position: '1',
    description: 'Deep clean',
    service_date: '',
    customer_name: '',
    service_address: '',
    quantity: '2',
    hours: '5.5',
    unit_price: '$100.00',
    amount: '$200.00',
  })
})

Deno.test('renderInvoice shows the logo section only when hasLogo is true', () => {
  const tpl =
    '{{#has_logo}}<img src="{{assets_url}}/logo.png" alt="" />{{/has_logo}}{{^has_logo}}[no-logo]{{/has_logo}}'
  assertStringIncludes(
    renderInvoice(tpl, input({ hasLogo: true })),
    '<img src="http:&#x2F;&#x2F;127.0.0.1:54321&#x2F;storage&#x2F;v1&#x2F;object&#x2F;public&#x2F;invoice-assets&#x2F;abc/logo.png" alt="" />',
  )
  assertEquals(renderInvoice(tpl, input({ hasLogo: false })), '[no-logo]')
})

Deno.test('buildView fills the contact placeholders and leaves them empty when not set', () => {
  const company = buildView(
    input({
      billTo: {
        name: 'Maids in Pink',
        address: null,
        email: 'ap@mip.test',
        contactNo: '780-555-0199',
      },
    }),
  )
  assertEquals(company.company_contact_no, '403-555-0100')
  assertEquals(company.billing_name, 'Maids in Pink')
  assertEquals(company.billing_email, 'ap@mip.test')
  assertEquals(company.billing_contact_no, '780-555-0199')
  const client = buildView(input({ issuer: { ...input().issuer, contactNo: null } }))
  assertEquals(client.company_contact_no, '')
  assertEquals(client.billing_name, 'Ellen Park')
  assertEquals(client.billing_address, '')
  assertEquals(client.billing_email, '')
  assertEquals(client.billing_contact_no, '')
})

Deno.test('buildView gives billing_address the same value as bill_to_address', () => {
  const view = buildView(
    input({
      billTo: {
        name: 'Ellen Park',
        address: {
          address_line_1: '9 Elm St',
          address_line_2: null,
          city: 'Calgary',
          province_state: 'AB',
          postal_code: 'T2P 1J9',
          country_code: 'CA',
        },
        email: null,
        contactNo: '403-555-0111',
      },
    }),
  )
  assertEquals(view.billing_address, '9 Elm St, Calgary, AB, T2P 1J9, CA')
  assertEquals(view.billing_address, view.bill_to_address)
  assertEquals(view.billing_contact_no, '403-555-0111')
  assertEquals(view.billing_email, '')
})

Deno.test('renderInvoice shows the contact sections only when set', () => {
  const template =
    '{{#company_contact_no}}[C:{{company_contact_no}}]{{/company_contact_no}}{{#billing_email}}[E:{{billing_email}}]{{/billing_email}}{{#billing_contact_no}}[T:{{billing_contact_no}}]{{/billing_contact_no}}'
  assertEquals(renderInvoice(template, input()), '[C:403-555-0100]')
  assertEquals(
    renderInvoice(
      template,
      input({
        billTo: { name: 'MIP', address: null, email: 'ap@mip.test', contactNo: '780-555-0199' },
      }),
    ),
    '[C:403-555-0100][E:ap@mip.test][T:780-555-0199]',
  )
})

Deno.test('buildView leaves a draft number empty and titles the page "Invoice #"', () => {
  const view = buildView(input({ invoiceNumber: null }))
  assertEquals(view.invoice_number, '')
  assertEquals(view.invoice_title, 'Invoice #')
})

Deno.test('hasUnescapedPlaceholder finds triple braces and ampersand tags', () => {
  assertEquals(hasUnescapedPlaceholder('<p>{{{notes}}}</p>'), true)
  assertEquals(hasUnescapedPlaceholder('<p>{{&notes}}</p>'), true)
  assertEquals(hasUnescapedPlaceholder('<p>{{notes}}</p>'), false)
})

Deno.test('renderInvoice repeats the line section and escapes values', () => {
  const html = renderInvoice(
    '<title>{{invoice_number}}</title>{{#lines}}<tr><td>{{position}}</td><td>{{description}}</td><td>{{quantity}}</td><td>{{unit_price}}</td><td>{{amount}}</td></tr>{{/lines}}',
    input(),
  )
  assertStringIncludes(html, '<title>TT-20261201-01</title>')
  assertStringIncludes(
    html,
    '<td>1</td><td>Regular clean</td><td>2</td><td>$100.00</td><td>$200.00</td>',
  )
  assertStringIncludes(html, '<td>2</td><td>Oven &lt;b&gt;</td><td>1.5</td>')
  assertEquals(html.includes('{{'), false)
})

Deno.test('renderInvoice shows notes and void sections only when set', () => {
  const template = '{{#notes}}[N:{{notes}}]{{/notes}}{{#voided}}[VOID]{{/voided}}'
  assertEquals(renderInvoice(template, input()), '')
  assertEquals(
    renderInvoice(template, input({ notes: 'Thanks', voided: true })),
    '[N:Thanks][VOID]',
  )
})

Deno.test('renderInvoice fills the legacy placeholders', () => {
  const html = renderInvoice(
    '{{line_items}}|{{property_address}}|{{service_date}}|{{client_full_name}}',
    input(),
  )
  assertEquals(html, 'Regular clean: $200.00\nOven &lt;b&gt;: $50.50|||Ellen Park')
})

Deno.test('renderInvoice refuses a template with an unescaped placeholder', () => {
  assertThrows(() => renderInvoice('{{{notes}}}', input()), UnsafeTemplateError)
})
