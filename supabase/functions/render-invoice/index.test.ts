// Run with: deno test --allow-env --allow-net supabase/functions/render-invoice/
// No database: the handler is given a stub client.
import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { assetsBaseUrl, handler } from './index.ts'

function post(
  body: unknown,
  headers: Record<string, string> = { Authorization: 'Bearer test' },
): Request {
  return new Request('http://localhost/render-invoice', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

// deno-lint-ignore no-explicit-any
const noDb = (() => {
  throw new Error('the database must not be used')
}) as any

Deno.test('OPTIONS answers the CORS preflight', async () => {
  const res = await handler(
    new Request('http://localhost/render-invoice', { method: 'OPTIONS' }),
    noDb,
  )
  assertEquals(res.status, 204)
})

Deno.test('GET is refused', async () => {
  const res = await handler(new Request('http://localhost/render-invoice'), noDb)
  assertEquals(res.status, 405)
})

Deno.test('a request without an Authorization header is refused', async () => {
  const res = await handler(post({ invoice_id: 'x' }, {}), noDb)
  assertEquals(res.status, 401)
})

Deno.test('a body with neither invoice_id nor draft is refused', async () => {
  const res = await handler(post({}), () => ({}) as never)
  assertEquals(res.status, 400)
})

Deno.test('an invoice_id that is not a uuid is refused', async () => {
  const res = await handler(post({ invoice_id: 'nope' }), () => ({}) as never)
  assertEquals(res.status, 400)
})

Deno.test('a draft that sets both a client and a company is refused', async () => {
  const id = '00000000-0000-0000-0000-000000000001'
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: id,
        client_id: id,
        bill_to_company_id: id,
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    () => ({}) as never,
  )
  assertEquals(res.status, 400)
})

function fakeDb(
  tables: Record<string, unknown>,
  rpcResult?: unknown,
  storageList: (prefix: string) => {
    data: Array<{ name: string }> | null
    error: unknown
  } = () => ({
    data: [],
    error: null,
  }),
) {
  return () =>
    ({
      from(table: string) {
        const eqFilters: Record<string, unknown> = {}
        const isFilters: Record<string, unknown> = {}
        const chain: any = {
          select: () => chain,
          eq: (col: string, val: unknown) => {
            eqFilters[col] = val
            return chain
          },
          is: (col: string, val: unknown) => {
            isFilters[col] = val
            return chain
          },
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => {
            const entry = tables[table] ?? null
            if (!Array.isArray(entry)) return { data: entry, error: null }
            const match = entry.find((row) => {
              const record = row as Record<string, unknown>
              return (
                Object.entries(eqFilters).every(([col, val]) => record[col] === val) &&
                Object.entries(isFilters).every(([col, val]) => record[col] === val)
              )
            })
            return { data: match ?? null, error: null }
          },
        }
        return chain
      },
      rpc: async () => ({ data: rpcResult, error: null }),
      storage: {
        from: () => ({
          list: async (prefix: string) => storageList(prefix),
        }),
      },
    }) as never
}

const ISSUER = '00000000-0000-0000-0000-0000000000a1'
const CLIENT = '00000000-0000-0000-0000-0000000000c1'
const INVOICE = '00000000-0000-0000-0000-0000000000f1'

Deno.test('a draft renders with the database prices and the variant template', async () => {
  const db = fakeDb(
    {
      invoice_templates: {
        template:
          '<title>{{invoice_title}}</title>{{#lines}}[{{description}}|{{amount}}]{{/lines}}{{total_due}} {{company_name}} {{client_full_name}}{{#terms_and_conditions}}[{{terms_and_conditions}}]{{/terms_and_conditions}}',
      },
      company_billing_details: {
        invoice_email: 'b@t.test',
        address_line_1: '1 Main',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P',
        country_code: 'CA',
      },
      companies: { name: 'The Tidy Team', contact_no: '403-555-0100' },
      clients: { name: 'Ellen Park' },
    },
    {
      gst_percent: 5,
      subtotal: 200,
      gst_amount: 10,
      total: 210,
      lines: [{ position: 1, description: 'Clean', quantity: 2, unit_price: 100, amount: 200 }],
    },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: CLIENT,
        bill_to_company_id: null,
        variant: 'classic',
        invoice_date: '2026-12-01',
        due_date: null,
        notes: null,
        terms_and_conditions: 'Net 14',
        lines: [{ description: 'Clean', quantity: 2, unit_price: 100 }],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals(
    (await res.json()).html,
    '<title>Invoice #</title>[Clean|$200.00]$210.00 The Tidy Team Ellen Park[Net 14]',
  )
})

Deno.test(
  'a draft that carries its invoice number shows it instead of the placeholder',
  async () => {
    const db = fakeDb(
      {
        invoice_templates: { template: '<title>{{invoice_title}}</title>{{client_full_name}}' },
        company_billing_details: {
          invoice_email: 'b@t.test',
          address_line_1: '1 Main',
          address_line_2: null,
          city: 'Calgary',
          province_state: 'AB',
          postal_code: 'T2P',
          country_code: 'CA',
        },
        companies: { name: 'The Tidy Team', contact_no: '403-555-0100' },
        clients: { name: 'Ellen Park' },
      },
      {
        gst_percent: 5,
        subtotal: 200,
        gst_amount: 10,
        total: 210,
        lines: [{ position: 1, description: 'Clean', quantity: 2, unit_price: 100, amount: 200 }],
      },
    )
    const res = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: CLIENT,
          bill_to_company_id: null,
          variant: 'classic',
          invoice_date: '2026-12-01',
          due_date: null,
          notes: null,
          invoice_number: 'TT-20261209-01',
          lines: [{ description: 'Clean', quantity: 2, unit_price: 100 }],
        },
      }),
      db,
    )
    assertEquals(res.status, 200)
    assertStringIncludes((await res.json()).html, '<title>TT-20261209-01</title>')
  },
)

function savedDb(statusId: string) {
  return fakeDb({
    invoices: {
      id: INVOICE,
      invoice_number: 'TT-20261201-01',
      invoice_date: '2026-12-01',
      due_date: null,
      notes: 'Thanks',
      terms_and_conditions: 'Net 14',
      invoice_status_id: statusId,
      paid_on: '2026-12-05',
      paid_amount: 210,
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      bill_to_company_id: null,
      gst_percent: 5,
      subtotal: 200,
      gst_amount: 10,
      total: 210,
      invoice_lines: [
        { position: 2, description: 'B', quantity: 1, unit_price: 50 },
        { position: 1, description: 'A', quantity: 2, unit_price: 75 },
      ],
      invoice_templates: {
        template:
          '{{invoice_number}}:{{#lines}}[{{description}}|{{amount}}]{{/lines}}{{#notes}}N{{notes}}{{/notes}}{{#terms_and_conditions}}T{{terms_and_conditions}}{{/terms_and_conditions}}',
      },
    },
    company_billing_details: {
      invoice_email: null,
      address_line_1: null,
      address_line_2: null,
      city: null,
      province_state: null,
      postal_code: null,
      country_code: null,
    },
    companies: { name: 'The Tidy Team' },
    clients: { name: 'Ellen Park' },
  })
}

const SENT = '20000000-0000-0000-0000-000000000002'
const PAID = '20000000-0000-0000-0000-000000000003'

Deno.test('a saved invoice renders from its stored template, lines and totals', async () => {
  const res = await handler(post({ invoice_id: INVOICE }), savedDb(SENT))
  assertEquals(res.status, 200)
  assertEquals((await res.json()).html, 'TT-20261201-01:[A|$150.00][B|$50.00]NThanksTNet 14')
})

Deno.test('a paid saved invoice renders exactly like a sent one', async () => {
  const sent = await handler(post({ invoice_id: INVOICE }), savedDb(SENT))
  const paid = await handler(post({ invoice_id: INVOICE }), savedDb(PAID))
  assertEquals(paid.status, 200)
  assertEquals((await paid.json()).html, (await sent.json()).html)
})

Deno.test('an invoice that is not found gives 404', async () => {
  const res = await handler(post({ invoice_id: INVOICE }), fakeDb({}))
  assertEquals(res.status, 404)
})

Deno.test('a draft with no template for the variant gives 404', async () => {
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: CLIENT,
        variant: 'nope',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    fakeDb({}, { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] }),
  )
  assertEquals(res.status, 404)
})

Deno.test('a draft billed to a company fills its email and contact number', async () => {
  const db = fakeDb(
    {
      invoice_templates: {
        template:
          '{{company_contact_no}}|{{billing_email}}|{{billing_contact_no}}|{{billing_name}}',
      },
      company_billing_details: {
        invoice_email: 'ap@mip.test',
        address_line_1: null,
        address_line_2: null,
        city: null,
        province_state: null,
        postal_code: null,
        country_code: null,
      },
      companies: { name: 'Maids in Pink', contact_no: '780-555-0199' },
    },
    { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
  )
  const res = await handler(
    post({
      draft: {
        issued_by_company_id: ISSUER,
        client_id: null,
        bill_to_company_id: '00000000-0000-0000-0000-0000000000b1',
        variant: 'classic',
        invoice_date: '2026-12-01',
        lines: [],
      },
    }),
    db,
  )
  assertEquals(res.status, 200)
  assertEquals((await res.json()).html, '780-555-0199|ap@mip.test|780-555-0199|Maids in Pink')
})

Deno.test(
  'a draft billed to a client fills the contact and address of its latest job',
  async () => {
    const db = fakeDb(
      {
        invoice_templates: {
          template:
            '[{{billing_name}}][{{billing_address}}][{{billing_email}}][{{billing_contact_no}}]',
        },
        company_billing_details: { invoice_email: 'b@t.test' },
        companies: { name: 'The Tidy Team', contact_no: '403-555-0100' },
        clients: { name: 'Ellen Park' },
        cleaning_jobs: {
          contacts: { contact_no: '403-555-0111' },
          properties: {
            address_line_1: '9 Elm St',
            address_line_2: null,
            city: 'Calgary',
            province_state: 'AB',
            postal_code: 'T2P 1J9',
            country_code: 'CA',
          },
        },
      },
      { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
    )
    const res = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: CLIENT,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals(
      (await res.json()).html,
      '[Ellen Park][9 Elm St, Calgary, AB, T2P 1J9, CA][][403-555-0111]',
    )
  },
)

Deno.test(
  'a draft billed to a client with no job leaves the address and contact empty',
  async () => {
    const db = fakeDb(
      {
        invoice_templates: { template: '[{{billing_address}}][{{billing_contact_no}}]' },
        company_billing_details: { invoice_email: 'b@t.test' },
        companies: { name: 'The Tidy Team', contact_no: '403-555-0100' },
        clients: { name: 'Ellen Park' },
      },
      { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
    )
    const res = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: CLIENT,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals((await res.json()).html, '[][]')
  },
)

Deno.test('assetsBaseUrl rewrites local kong:8000 and keeps hosted or configured URLs', () => {
  const prevPublic = Deno.env.get('ASSETS_PUBLIC_URL')
  const prevSupabase = Deno.env.get('SUPABASE_URL')
  try {
    Deno.env.delete('ASSETS_PUBLIC_URL')
    Deno.env.set('SUPABASE_URL', 'http://kong:8000')
    assertEquals(
      assetsBaseUrl(ISSUER),
      `http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/${ISSUER}`,
    )

    Deno.env.set('SUPABASE_URL', 'https://proj.supabase.co/')
    assertEquals(
      assetsBaseUrl(ISSUER),
      `https://proj.supabase.co/storage/v1/object/public/invoice-assets/${ISSUER}`,
    )

    Deno.env.set('ASSETS_PUBLIC_URL', 'http://custom.local:9000/')
    assertEquals(
      assetsBaseUrl(ISSUER),
      `http://custom.local:9000/storage/v1/object/public/invoice-assets/${ISSUER}`,
    )
  } finally {
    if (prevPublic === undefined) Deno.env.delete('ASSETS_PUBLIC_URL')
    else Deno.env.set('ASSETS_PUBLIC_URL', prevPublic)
    if (prevSupabase === undefined) Deno.env.delete('SUPABASE_URL')
    else Deno.env.set('SUPABASE_URL', prevSupabase)
  }
})

Deno.test('has_logo is true only when logo.png exists in the issuer folder', async () => {
  const tables = {
    invoice_templates: {
      template: '{{#has_logo}}LOGO{{/has_logo}}{{^has_logo}}NONE{{/has_logo}}',
    },
    company_billing_details: { invoice_email: 'b@t.test' },
    companies: { name: 'The Tidy Team', contact_no: null },
    clients: { name: 'Ellen Park' },
  }
  const priced = { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] }
  const body = {
    draft: {
      issued_by_company_id: ISSUER,
      client_id: CLIENT,
      variant: 'classic',
      invoice_date: '2026-12-01',
      lines: [],
    },
  }

  const withLogo = await handler(
    post(body),
    fakeDb(tables, priced, (prefix) => ({
      data: prefix === ISSUER ? [{ name: 'Figtree-Variable.woff2' }, { name: 'logo.png' }] : [],
      error: null,
    })),
  )
  assertEquals((await withLogo.json()).html, 'LOGO')

  const withoutLogo = await handler(
    post(body),
    fakeDb(tables, priced, () => ({
      data: [{ name: 'other-logo.png' }],
      error: null,
    })),
  )
  assertEquals((await withoutLogo.json()).html, 'NONE')

  const onStorageError = await handler(
    post(body),
    fakeDb(tables, priced, () => ({ data: null, error: { message: 'unavailable' } })),
  )
  assertEquals(onStorageError.status, 200)
  assertEquals((await onStorageError.json()).html, 'NONE')
})

Deno.test(
  'a draft prefers the matching company_billed_to_id template over the default',
  async () => {
    const MIP = '00000000-0000-0000-0000-0000000000b1'
    const OTHER = '00000000-0000-0000-0000-0000000000b2'
    const db = fakeDb(
      {
        invoice_templates: [
          {
            company_id: ISSUER,
            company_billed_to_id: null,
            variant: 'classic',
            draft: false,
            template: 'DEFAULT:{{billing_name}}',
          },
          {
            company_id: ISSUER,
            company_billed_to_id: MIP,
            variant: 'classic',
            draft: false,
            template: 'MIP:{{billing_name}}',
          },
        ],
        company_billing_details: { invoice_email: 'b@t.test' },
        companies: { name: 'Maids in Pink', contact_no: null },
      },
      { gst_percent: 5, subtotal: 0, gst_amount: 0, total: 0, lines: [] },
    )

    const matched = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: null,
          bill_to_company_id: MIP,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals((await matched.json()).html, 'MIP:Maids in Pink')

    const fallback = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: null,
          bill_to_company_id: OTHER,
          variant: 'classic',
          invoice_date: '2026-12-01',
          lines: [],
        },
      }),
      db,
    )
    assertEquals((await fallback.json()).html, 'DEFAULT:Maids in Pink')
  },
)

Deno.test(
  'a draft passes tip and line details through price_invoice_lines and buildView',
  async () => {
    const db = fakeDb(
      {
        invoice_templates: {
          default_show_qty: false,
          default_show_hours: true,
          template:
            '{{#lines}}[{{service_date}}|{{customer_name}}|{{service_address}}|{{hours}}|{{amount}}]{{/lines}}|H:{{total_hours}}|T:{{#tip}}{{tip}}{{/tip}}|D:{{total_due}}',
        },
        company_billing_details: { invoice_email: 'b@t.test' },
        companies: { name: 'Maids in Pink', contact_no: null },
      },
      {
        gst_percent: 5,
        subtotal: 120,
        gst_amount: 6,
        tip: 15,
        total: 141,
        total_hours: 4,
        lines: [
          {
            position: 1,
            description: null,
            service_date: '2026-11-10',
            customer_name: 'Wren Whitcombe',
            service_address: '12 Pine Rd',
            quantity: null,
            hours: 4,
            unit_price: 30,
            amount: 120,
          },
        ],
      },
    )
    const res = await handler(
      post({
        draft: {
          issued_by_company_id: ISSUER,
          client_id: null,
          bill_to_company_id: '00000000-0000-0000-0000-0000000000b1',
          variant: 'classic',
          invoice_date: '2026-11-15',
          tip: 15,
          show_qty: false,
          show_hours: true,
          lines: [
            {
              service_date: '2026-11-10',
              customer_name: 'Wren Whitcombe',
              service_address: '12 Pine Rd',
              hours: 4,
              unit_price: 30,
            },
          ],
        },
      }),
      db,
    )
    assertEquals(res.status, 200)
    assertEquals(
      (await res.json()).html,
      '[November 10, 2026|Wren Whitcombe|12 Pine Rd|4|$120.00]|H:4|T:$15.00|D:$141.00',
    )
  },
)
