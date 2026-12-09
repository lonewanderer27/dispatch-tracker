// Run with: deno test --allow-env --allow-net --allow-read supabase/functions/render-invoice/
// The Tidy Team's seeded invoice styles (T3C-F79): every page renders with 1, 8 and 40 lines, shows an optional
// block only when it is set, stays inside its asset folder, and is copied unchanged into its seed.
import { assert, assertEquals, assertMatch, assertStringIncludes } from 'jsr:@std/assert@1'
import { renderInvoice } from './render.ts'
import type { RenderInput, RenderLine } from './view.ts'

const VARIANTS = ['classic', 'modern', 'two-tone', 'bold-header']
const SEEDS = new URL('../../seeds/', import.meta.url)
const ASSETS = 'https://assets.example.test/invoice-assets/b0000000-0000-0000-0000-000000000001'

function readPage(variant: string): Promise<string> {
  return Deno.readTextFile(new URL(`invoice_templates/tidy-team-${variant}.html`, SEEDS))
}

function makeLines(count: number): RenderLine[] {
  return Array.from({ length: count }, (_, i) => ({
    description: i === 1 ? 'Deep clean, '.repeat(30) + 'end' : `Regular clean, visit ${i + 1}`,
    quantity: 2,
    unit_price: 60,
    amount: 120,
  }))
}

function input(overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    invoiceNumber: 'TT-20261201-01',
    invoiceDate: '2026-12-01',
    dueDate: null,
    notes: null,
    voided: false,
    issuer: {
      name: 'The Tidy Team',
      invoiceEmail: 'billing@tidyteam.example',
      contactNo: null,
      address: {
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P 1J9',
        country_code: 'CA',
      },
    },
    billTo: { name: 'Alex Client', address: null, email: null, contactNo: null },
    gstPercent: 5,
    subtotal: 120,
    gstAmount: 6,
    total: 126,
    lines: makeLines(1),
    paid: null,
    assetsUrl: ASSETS,
    ...overrides,
  }
}

const FULL: Partial<RenderInput> = {
  dueDate: '2026-12-15',
  notes: 'Gate code 1234.\nKeys under the mat.',
  billTo: {
    name: 'Total Home Care',
    address: {
      address_line_1: '200 Second Ave',
      address_line_2: 'Unit 4',
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0K1',
      country_code: 'CA',
    },
    email: 'accounts@thc.example',
    contactNo: '780-555-0199',
  },
  lines: makeLines(8),
  paid: { paidOn: '2026-12-02', method: 'Bank transfer', reference: 'EFT-0001' },
}

// The text a reader sees, with tags removed and spaces collapsed.
function text(html: string): string {
  return html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

function rowCount(html: string): number {
  return html.match(/<td class="desc">/g)?.length ?? 0
}

for (const variant of VARIANTS) {
  Deno.test(`${variant}: a short invoice shows no optional block`, async () => {
    const html = renderInvoice(await readPage(variant), input())
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertStringIncludes(html, '<title>TT-20261201-01</title>')
    assertEquals(rowCount(html), 1)
    const shown = text(html)
    for (const absent of ['Notes', 'Due date', 'Paid on', 'Void']) {
      assert(!shown.includes(absent), `"${absent}" is shown`)
    }
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
    assertStringIncludes(shown, 'Please send your payment to billing@tidyteam.example .')
    assert(!shown.includes('780-555'), 'a client bill-to shows a contact number')
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
  })

  Deno.test(`${variant}: a paid invoice with notes, a due date and a company bill-to`, async () => {
    const html = renderInvoice(await readPage(variant), input(FULL))
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(html), 8)
    const shown = text(html)
    assertStringIncludes(shown, 'accounts@thc.example')
    assertStringIncludes(shown, '780-555-0199')
    assertStringIncludes(shown, 'Gate code 1234.')
    assertStringIncludes(shown, 'Due date: December 15, 2026')
    assertStringIncludes(shown, '200 Second Ave, Unit 4, Edmonton, AB, T5J 0K1, CA')
    assertStringIncludes(shown, 'Paid on December 2, 2026 by Bank transfer, reference EFT-0001.')
    assert(!shown.includes('Please send your payment'), 'a paid invoice still asks for payment')
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
  })

  Deno.test(`${variant}: a client bill-to shows its job address and contact number`, async () => {
    const html = renderInvoice(
      await readPage(variant),
      input({
        billTo: {
          name: 'Alex Client',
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
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    const shown = text(html)
    assertStringIncludes(shown, 'Alex Client')
    assertStringIncludes(shown, '9 Elm St, Calgary, AB, T2P 1J9, CA')
    assertStringIncludes(shown, '403-555-0111')
    assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
  })

  Deno.test(`${variant}: a paid invoice without method or reference`, async () => {
    const paid = { paidOn: '2026-12-02', method: null, reference: null }
    const shown = text(renderInvoice(await readPage(variant), input({ paid })))
    assertStringIncludes(shown, 'Paid on December 2, 2026.')
  })

  Deno.test(`${variant}: a void invoice with 40 lines`, async () => {
    const html = renderInvoice(
      await readPage(variant),
      input({ lines: makeLines(40), voided: true }),
    )
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(html), 40)
    assertMatch(html, /<p class="void">Void<\/p>/)
    assert(
      !text(html).includes('Please send your payment'),
      'a void invoice still asks for payment',
    )
  })

  Deno.test(`${variant}: an unsaved draft is titled "Assigned on save"`, async () => {
    const html = renderInvoice(await readPage(variant), input({ invoiceNumber: null }))
    assertStringIncludes(html, '<title>Assigned on save</title>')
  })

  Deno.test(`${variant}: values are escaped`, async () => {
    const lines = [{ description: '<b>Oven</b>', quantity: 1, unit_price: 10, amount: 10 }]
    const html = renderInvoice(await readPage(variant), input({ lines }))
    assertStringIncludes(html, '&lt;b&gt;Oven&lt;&#x2F;b&gt;')
  })

  Deno.test(`${variant}: no script and no file outside the asset folder`, async () => {
    const page = await readPage(variant)
    assert(
      !/<script|<link|<iframe|@import|\son[a-z]+=/i.test(page),
      'a script, link or import is used',
    )
    for (const [, url] of page.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
      assert(
        /^(\{\{assets_url\}\}\/|mailto:\{\{invoice_email\}\}$)/.test(url),
        `${url} leaves the folder`,
      )
    }
    for (const [, url] of page.matchAll(/url\(\s*'?([^')]*)/g)) {
      assert(!url.includes(':') && !url.startsWith('/'), `${url} is not a file of the folder`)
    }
    assertStringIncludes(page, '<base href="{{assets_url}}/" />')
  })
}

for (const variant of VARIANTS) {
  Deno.test(`${variant}: the issuer contact number shows only when set`, async () => {
    const page = await readPage(variant)
    const base = input()
    assert(!text(renderInvoice(page, base)).includes('403-555-0100'))
    const withNo = input({ issuer: { ...base.issuer, contactNo: '403-555-0100' } })
    assertStringIncludes(text(renderInvoice(page, withNo)), '403-555-0100')
  })
}

Deno.test('the seed holds every page unchanged', async () => {
  const sql = await Deno.readTextFile(new URL('24_invoice_template_styles.sql', SEEDS))
  const blocks = new Map(
    [...sql.matchAll(/\('([a-z-]+)', \$html\$([\s\S]*?)\$html\$\)/g)].map(([, v, html]) => [
      v,
      html,
    ]),
  )
  assertEquals([...blocks.keys()], VARIANTS)
  for (const variant of VARIANTS) {
    assert(blocks.get(variant) === (await readPage(variant)), `${variant} differs from its file`)
  }
})
