// Run with: deno test --allow-env --allow-net --allow-read supabase/functions/render-invoice/
// The Tidy Team's seeded invoice styles (T3C-F79): every page renders with 1, 8 and 40 lines, shows an
// optional block only when it is set, a default note and a default terms and conditions sentence when
// the invoice has none, stays inside its asset folder, and is copied unchanged into its seed.
import { assert, assertEquals, assertMatch, assertStringIncludes } from 'jsr:@std/assert@1'
import { renderInvoice } from './render.ts'
import type { RenderInput, RenderLine } from './view.ts'

const VARIANTS = ['classic']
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
    termsAndConditions: null,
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
    assetsUrl: ASSETS,
    hasLogo: true,
    ...overrides,
  }
}

const FULL: Partial<RenderInput> = {
  dueDate: '2026-12-15',
  notes: 'Gate code 1234.\nKeys under the mat.',
  termsAndConditions: 'Payment within 14 days.',
  billTo: {
    name: 'Maids in Pink',
    address: {
      address_line_1: '200 Second Ave',
      address_line_2: 'Unit 4',
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0K1',
      country_code: 'CA',
    },
    email: 'accounts@maidsinpink.example',
    contactNo: '780-555-0199',
  },
  lines: makeLines(8),
}

// The text a reader sees, with tags removed and spaces collapsed.
function text(html: string): string {
  return html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

function rowCount(html: string): number {
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? ''
  return tbody.match(/<tr>/g)?.length ?? 0
}

for (const variant of VARIANTS) {
  Deno.test(
    `${variant}: a short invoice shows the default note and no other optional block`,
    async () => {
      const html = renderInvoice(await readPage(variant), input())
      assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
      assertStringIncludes(html, '<title>TT-20261201-01</title>')
      assertEquals(rowCount(html), 1)
      const shown = text(html)
      for (const absent of ['Due date', 'Paid', 'Void']) {
        assert(!shown.includes(absent), `"${absent}" is shown`)
      }
      assertStringIncludes(shown, 'TT-20261201-01')
      assertStringIncludes(shown, 'It was great doing business with you!')
      assertStringIncludes(shown, 'Business No.: 750172363')
      assertStringIncludes(shown, 'License No.: 750172363-RT0001')
      assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
      assertStringIncludes(shown, 'Terms and Conditions')
      assertStringIncludes(shown, 'Please make the payment by the due date.')
      assert(!shown.includes('Please send your payment'), 'the old payment sentence is shown')
      assert(!shown.includes('780-555'), 'a client bill-to shows a contact number')
      assert(!/<p[^>]*>\s*<\/p>/.test(html), 'an empty paragraph is left')
    },
  )

  Deno.test(`${variant}: an invoice with notes, a due date and a company bill-to`, async () => {
    const html = renderInvoice(await readPage(variant), input(FULL))
    assert(!html.includes('{{') && !html.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(html), 8)
    const shown = text(html)
    assertStringIncludes(shown, 'accounts@maidsinpink.example')
    assertStringIncludes(shown, '780-555-0199')
    assertStringIncludes(shown, 'Gate code 1234.')
    assert(
      !shown.includes('It was great doing business with you!'),
      'the default note is shown beside the invoice notes',
    )
    assertStringIncludes(shown, 'Due date: December 15, 2026')
    assertStringIncludes(shown, '200 Second Ave, Unit 4, Edmonton, AB, T5J 0K1, CA')
    assertStringIncludes(shown, 'Payment within 14 days.')
    assert(
      !shown.includes('Please make the payment by the due date.'),
      'the default terms are shown beside the invoice terms',
    )
    assert(!shown.includes('Please send your payment'), 'the old payment sentence is shown')
    assert(!/paid/i.test(shown), 'the invoice mentions paid')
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

  Deno.test(`${variant}: has no paid stamp or paid placeholder`, async () => {
    const page = await readPage(variant)
    assert(!/paid|stamp/i.test(page), 'the template still has a paid section')
    assertStringIncludes(page, '{{#terms_and_conditions}}')
    assertStringIncludes(page, 'class="terms_and_conditions"')
    const shown = text(renderInvoice(page, input(FULL)))
    assert(!/paid/i.test(shown), 'the invoice mentions paid')
    assertStringIncludes(shown, 'Payment within 14 days.')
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
      !text(html).includes('Please make the payment'),
      'a void invoice still shows the terms and conditions',
    )
  })

  Deno.test(`${variant}: an unsaved draft is titled "Invoice #"`, async () => {
    const html = renderInvoice(await readPage(variant), input({ invoiceNumber: null }))
    assertStringIncludes(html, '<title>Invoice #</title>')
    if (variant === 'classic') {
      assertStringIncludes(text(html), 'Invoice #: Assigned on save')
    }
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
  const entries = [
    ...sql.matchAll(
      /\('[0-9a-f-]+', '([a-z-]+)', (null::uuid|'[0-9a-f-]+'::uuid), (true|false), (true|false), \$html\$([\s\S]*?)\$html\$\)/g,
    ),
  ].map(([, variant, billedTo, defaultShowQty, defaultShowHours, html]) => ({
    key: `${variant}:${billedTo === 'null::uuid' ? 'default' : billedTo}`,
    defaultShowQty: defaultShowQty === 'true',
    defaultShowHours: defaultShowHours === 'true',
    html,
  }))
  const expectedFiles: Array<[string, string, boolean, boolean]> = [
    ...VARIANTS.map((variant): [string, string, boolean, boolean] => [
      `${variant}:default`,
      `invoice_templates/tidy-team-${variant}.html`,
      true,
      false,
    ]),
    [
      "classic:'b0000000-0000-0000-0000-000000000003'::uuid",
      'invoice_templates/tidy-team-to-maids-in-pink.html',
      false,
      true,
    ],
  ]
  assertEquals(
    entries.map((e) => e.key),
    expectedFiles.map(([k]) => k),
  )
  for (const [key, relPath, expectedQty, expectedHours] of expectedFiles) {
    const entry = entries.find((e) => e.key === key)
    assert(entry?.html === (await Deno.readTextFile(new URL(relPath, SEEDS))), `${relPath} differs`)
    assertEquals(entry?.defaultShowQty, expectedQty, `${relPath} defaultShowQty`)
    assertEquals(entry?.defaultShowHours, expectedHours, `${relPath} defaultShowHours`)
  }
})

Deno.test(
  'tidy-team-to-maids-in-pink renders Date / Customer, Service Address, Hours, Total Manpower Hours, optional Tip, and Payment Terms',
  async () => {
    const page = await Deno.readTextFile(
      new URL('invoice_templates/tidy-team-to-maids-in-pink.html', SEEDS),
    )
    assert(!/paid|stamp/i.test(page), 'the template mentions paid or stamp')
    assert(!/<script|<link|<iframe|@import|\son[a-z]+=/i.test(page), 'disallowed tag or handler')
    assertStringIncludes(page, 'Date / Customer')
    assertStringIncludes(page, 'Service Address')
    assertStringIncludes(page, 'Hours')
    assertStringIncludes(page, 'Total Manpower Hours')

    const shortHtml = renderInvoice(
      page,
      input({
        showQty: false,
        showHours: true,
        billTo: { name: 'Maids in Pink', address: null, email: null, contactNo: null },
        lines: [
          {
            description: null,
            service_date: '2026-11-09',
            customer_name: 'Wren Whitcombe',
            service_address: '42 Oak Ave, Edmonton, AB',
            quantity: null,
            hours: 6,
            unit_price: 30,
            amount: 180,
          },
        ],
        subtotal: 180,
        gstAmount: 9,
        total: 189,
        totalHours: 6,
      }),
    )
    assert(!shortHtml.includes('{{') && !shortHtml.includes('}}'), 'a placeholder is left')
    assertEquals(rowCount(shortHtml), 1)
    assert(!text(shortHtml).includes('Qty'), 'Qty column rendered when showQty is false')
    assertStringIncludes(
      shortHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> TT-20261201-01</p>',
    )
    assertStringIncludes(shortHtml, '<div class="line-date">November 9, 2026</div>')
    assertStringIncludes(shortHtml, '<div class="line-customer">Wren Whitcombe</div>')
    const shortText = text(shortHtml)
    assertStringIncludes(shortText, 'Maids in Pink')
    assertStringIncludes(shortText, '42 Oak Ave, Edmonton, AB')
    assertStringIncludes(shortText, 'Total Manpower Hours 6')
    assert(!shortText.includes('Tip'), 'Tip row shown when tip is 0')
    assertStringIncludes(shortText, 'Payment is due upon receipt.')
    assertStringIncludes(shortText, 'Please reference invoice TT-20261201-01 with payment.')
    assertStringIncludes(shortText, 'Thank you for your business!')
    assertStringIncludes(shortText, 'regular-cleaning partner rate of $30.00')

    const bothHtml = renderInvoice(
      page,
      input({
        showQty: true,
        showHours: true,
        lines: [
          {
            description: null,
            service_date: '2026-11-09',
            customer_name: 'Wren Whitcombe',
            service_address: '42 Oak Ave, Edmonton, AB',
            quantity: 2,
            hours: 6,
            unit_price: 90,
            amount: 180,
          },
        ],
        totalHours: 6,
      }),
    )
    const bothText = text(bothHtml)
    assertStringIncludes(bothText, 'Qty')
    assertStringIncludes(bothText, 'Hours')
    assertStringIncludes(bothText, 'Total Manpower Hours 6')

    const withBillingNameHtml = renderInvoice(
      page,
      input({
        showQty: false,
        showHours: true,
        issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' },
      }),
    )
    assertStringIncludes(text(withBillingNameHtml), 'The Tidy Team')
    assert(
      !text(withBillingNameHtml).includes('The Tidy Team Cleaning Inc.'),
      'Maids in Pink template must not show company_billing_details.name',
    )

    const withTipHtml = renderInvoice(
      page,
      input({
        showQty: false,
        showHours: true,
        tip: 25,
        total: 151,
        totalHours: 2,
      }),
    )
    assertStringIncludes(text(withTipHtml), 'Tip $25.00 TOTAL DUE $151.00')

    const draftHtml = renderInvoice(
      page,
      input({ showQty: false, showHours: true, invoiceNumber: null }),
    )
    assertStringIncludes(
      draftHtml,
      '<p class="inv-number"><strong>Invoice #:</strong> Assigned on save</p>',
    )
    assertStringIncludes(
      text(draftHtml),
      'Payment is due upon receipt. Please reference invoice Assigned on save with payment.',
    )

    const fullHtml = renderInvoice(page, input({ showQty: false, showHours: true, ...FULL }))
    assertEquals(rowCount(fullHtml), 8)
    const fullText = text(fullHtml)
    assertStringIncludes(fullText, 'Gate code 1234.')
    assertStringIncludes(fullText, 'Payment within 14 days.')
    assert(
      !fullText.includes('regular-cleaning partner rate'),
      'default note shown with custom notes',
    )

    const voidHtml = renderInvoice(
      page,
      input({ showQty: false, showHours: true, lines: makeLines(40), voided: true }),
    )
    assertEquals(rowCount(voidHtml), 40)
    assertMatch(voidHtml, /<p class="void">Void<\/p>/)
    assert(!text(voidHtml).includes('Payment is due upon receipt'), 'void invoice shows terms')
  },
)

for (const variant of VARIANTS) {
  Deno.test(
    `${variant}: shows company name bold above the issuer billingName when set`,
    async () => {
      const page = await readPage(variant)
      const html = renderInvoice(
        page,
        input({ issuer: { ...input().issuer, billingName: 'The Tidy Team Cleaning Inc.' } }),
      )
      assertStringIncludes(html, '<p class="sender">The Tidy Team</p>')
      assertStringIncludes(html, '<p>The Tidy Team Cleaning Inc.</p>')
      const shown = text(html)
      assert(
        shown.indexOf('The Tidy Team') < shown.indexOf('The Tidy Team Cleaning Inc.'),
        'the billing name is shown above the company name',
      )
      assert(
        !text(renderInvoice(page, input())).includes('The Tidy Team Cleaning Inc.'),
        'the billing name line is hidden when unset',
      )
    },
  )

  Deno.test(`${variant}: shows tip only when greater than zero`, async () => {
    const page = await readPage(variant)
    assert(!text(renderInvoice(page, input({ tip: 0 }))).includes('Tip'))
    const withTip = text(renderInvoice(page, input({ tip: 15, total: 141 })))
    assertStringIncludes(withTip, 'Tip $15.00')
  })

  Deno.test(`${variant}: toggles Qty, Hours, and Both columns`, async () => {
    const page = await readPage(variant)
    const qtyOnly = text(renderInvoice(page, input({ showQty: true, showHours: false })))
    assertStringIncludes(qtyOnly, 'Qty')
    assert(!qtyOnly.includes('Hours'))
    assert(!qtyOnly.includes('Total Manpower Hours'))

    const both = text(
      renderInvoice(
        page,
        input({
          showQty: true,
          showHours: true,
          lines: [{ description: 'Clean', quantity: 2, hours: 3.5, unit_price: 60, amount: 120 }],
          totalHours: 3.5,
        }),
      ),
    )
    assertStringIncludes(both, 'Qty')
    assertStringIncludes(both, 'Hours')
    assertStringIncludes(both, 'Total Manpower Hours 3.5')
  })

  Deno.test(`${variant}: omits the logo image when hasLogo is false`, async () => {
    const page = await readPage(variant)
    assertStringIncludes(renderInvoice(page, input({ hasLogo: true })), '<img class="logo"')
    const withoutLogo = renderInvoice(page, input({ hasLogo: false }))
    assert(!withoutLogo.includes('<img'), 'an img element is left when the company has no logo')
    assert(!withoutLogo.includes('{{') && !withoutLogo.includes('}}'), 'a placeholder is left')
    assertStringIncludes(text(withoutLogo), 'The Tidy Team')
  })
}
