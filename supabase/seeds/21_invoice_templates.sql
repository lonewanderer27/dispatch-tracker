-- Local development seed: invoice templates. NEVER run against a hosted project.

-- Reference data: one starting invoice template per company. `template` is the whole HTML page, with its
-- CSS inside a <style> block. The other companies' pages are also kept as files in
-- supabase/seeds/invoice_templates/. The Tidy Team page below is only the starting value of its classic
-- row: 24_invoice_template_styles.sql replaces it with invoice_templates/tidy-team-classic.html.
-- The Total Home Care, Maids in Pink and Diamond MIP pages are invented for local development (not Finance-approved).
-- Safe to run more than once.
insert into public.invoice_templates (company_id, template, draft, version)
select c.id, v.template, false, 1
from (values
  ('The Tidy Team', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Invoice {{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice. Colours and type are the brand tokens (docs/architecture/0010-Branding.md):
         berry-600 accent, cocoa text, near-white ground, Anton (Impact fallback) for the display type and
         Figtree for the rest. No font files are loaded, so the stacks fall back to system fonts. */

      :root {
        --berry-600: #b61f47;
        --cocoa-700: #3e2318;
        --cocoa-500: #6b402f;
        --gold: #f4c77c;
        --ground: #f7f7f7;
        --rule: #e6d9d3;
        --font-display: 'Anton', Impact, 'Arial Narrow', sans-serif;
        --font-sans: Figtree, system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 32px 16px;
        background: var(--ground);
        color: var(--cocoa-700);
        font-family: var(--font-sans);
        font-size: 16px;
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .invoice {
        max-width: 680px;
        margin: 0 auto;
        background: #fff;
        border-radius: 12px;
        overflow: hidden;
      }

      p {
        margin: 0;
      }

      /* Brand bar: sparkle plus the company name, as in the app sidebar and the auth emails. */
      .masthead {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 20px 32px;
        background: var(--berry-600);
        color: #fff;
        font-family: var(--font-display);
        font-size: 22px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }

      .masthead .sparkle {
        color: var(--gold);
      }

      .heading,
      .bill-to,
      .line-items,
      .totals,
      .payment,
      .thanks {
        margin: 0 32px;
      }

      .heading {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 4px 16px;
        padding: 28px 0 20px;
        border-bottom: 1px solid var(--rule);
      }

      .heading h1 {
        margin: 0;
        font-family: var(--font-display);
        font-size: 28px;
        font-weight: 400;
        letter-spacing: 0.02em;
        text-transform: uppercase;
      }

      .heading .date {
        color: var(--cocoa-500);
      }

      .bill-to {
        padding: 20px 0 24px;
      }

      .bill-to .label {
        color: var(--cocoa-500);
        font-size: 13px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }

      .bill-to .client {
        font-size: 18px;
        font-weight: 700;
      }

      .bill-to p:last-child {
        margin-top: 8px;
        color: var(--cocoa-500);
      }

      table {
        width: calc(100% - 64px);
        border-collapse: collapse;
      }

      /* Multi-line text, one "name: price" per line. Line breaks are kept. */
      .line-items {
        padding: 12px 0;
        border-top: 1px solid var(--rule);
        border-bottom: 1px solid var(--rule);
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .totals {
        margin-top: 8px;
      }

      .totals th,
      .totals td {
        padding: 6px 0;
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .totals .total-due th,
      .totals .total-due td {
        padding-top: 12px;
        border-top: 2px solid var(--berry-600);
        color: var(--berry-600);
        font-size: 20px;
        font-weight: 700;
      }

      .payment {
        margin-top: 28px;
        padding: 16px 20px;
        background: var(--ground);
        border-left: 4px solid var(--berry-600);
        border-radius: 4px;
        overflow-wrap: anywhere;
      }

      .payment a {
        color: var(--berry-600);
        font-weight: 600;
      }

      .thanks {
        padding: 28px 0 32px;
        color: var(--cocoa-500);
        text-align: center;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      @media (max-width: 480px) {
        body {
          padding: 0;
        }

        .invoice {
          border-radius: 0;
        }
      }

      @media print {
        @page {
          size: Letter;
          margin: 0.5in;
        }

        body {
          padding: 0;
          background: #fff;
        }
      }
    </style>
  </head>
  <body>
    <main class="invoice">
      <header class="masthead">
        <span class="sparkle" aria-hidden="true">&#10022;</span>
        <span class="company">{{company_name}}</span>
      </header>

      <section class="heading">
        <h1>Invoice {{invoice_number}}</h1>
        <p class="date">Date: {{date_today}}</p>
      </section>

      <section class="bill-to">
        <p class="label">Bill to:</p>
        <p class="client">{{client_full_name}}</p>
        <p>{{property_address}}</p>
        <p>Service date: {{service_date}}</p>
      </section>

      <!--
        The line items are a list of area or item names with prices, as multi-line text: one per
        line, for example "Regular cleaning, 3 BR: $239.00". Line breaks are kept. (No placeholder
        braces in this comment: the template engine would fill them in.)
      -->
      <section class="line-items" aria-label="Services">{{line_items}}</section>

      <table class="totals">
        <caption class="visually-hidden">
          Totals
        </caption>
        <tbody>
          <tr>
            <th scope="row">Subtotal</th>
            <td>{{subtotal}}</td>
          </tr>
          <tr>
            <th scope="row">GST ({{gst_percent}}%)</th>
            <td>{{gst_amount}}</td>
          </tr>
          <tr class="total-due">
            <th scope="row">Total due (CAD)</th>
            <td>{{total_due}}</td>
          </tr>
        </tbody>
      </table>

      <section class="payment">
        <p>
          You may send your payment to
          <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>
        </p>
      </section>

      <footer class="thanks">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Total Home Care', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Invoice {{invoice_number}}</title>
    <style>
      /* Total Home Care invoice (invented for local development, not Finance-approved).
         Design: a cyan side rail and card blocks, system sans type, no assets. Motif colour: cyan. */

      :root {
        --cyan-700: #0e7490;
        --cyan-100: #cffafe;
        --cyan-50: #ecfeff;
        --ink: #0f2a33;
        --muted: #4b6670;
        --line: #bfe3ec;
        --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 24px 12px;
        background: #e6f4f8;
        color: var(--ink);
        font-family: var(--font-sans);
        font-size: 15px;
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .invoice {
        max-width: 640px;
        margin: 0 auto;
        background: #fff;
        border-left: 14px solid var(--cyan-700);
        border-radius: 6px;
        padding: 28px 28px 32px;
      }

      p {
        margin: 0;
      }

      .top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }

      .company {
        font-size: 20px;
        font-weight: 800;
        color: var(--cyan-700);
        letter-spacing: 0.01em;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }

      .title p {
        color: var(--muted);
      }

      .card {
        margin-top: 20px;
        padding: 16px 18px;
        background: var(--cyan-50);
        border: 1px solid var(--line);
        border-radius: 8px;
      }

      .card .label {
        margin-bottom: 4px;
        color: var(--cyan-700);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .card .client {
        font-size: 17px;
        font-weight: 700;
      }

      .card p + p {
        margin-top: 4px;
        color: var(--muted);
      }

      /* Multi-line text, one "name: price" per line. Line breaks are kept. */
      .services {
        margin-top: 20px;
        padding: 14px 18px;
        border: 1px solid var(--line);
        border-radius: 8px;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .services .label {
        margin-bottom: 6px;
        color: var(--cyan-700);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .sums {
        margin-top: 20px;
        display: grid;
        grid-template-columns: 1fr auto;
        row-gap: 6px;
        column-gap: 16px;
        font-variant-numeric: tabular-nums;
      }

      .sums .due {
        margin-top: 8px;
        padding-top: 10px;
        border-top: 2px solid var(--cyan-700);
        color: var(--cyan-700);
        font-size: 19px;
        font-weight: 800;
      }

      .sums .amount {
        text-align: right;
        white-space: nowrap;
      }

      .pay {
        margin-top: 24px;
        padding: 14px 18px;
        background: var(--cyan-700);
        color: #fff;
        border-radius: 8px;
        overflow-wrap: anywhere;
      }

      .pay a {
        color: #fff;
        font-weight: 700;
      }

      .thanks {
        margin-top: 24px;
        color: var(--muted);
        font-size: 14px;
      }

      @media (max-width: 480px) {
        body {
          padding: 0;
        }

        .invoice {
          border-radius: 0;
        }
      }

      @media print {
        @page {
          size: Letter;
          margin: 0.5in;
        }

        body {
          padding: 0;
          background: #fff;
        }
      }
    </style>
  </head>
  <body>
    <main class="invoice">
      <header class="top">
        <p class="company">{{company_name}}</p>
        <div class="title">
          <h1>Invoice {{invoice_number}}</h1>
          <p>Date: {{date_today}}</p>
        </div>
      </header>

      <section class="card">
        <p class="label">Bill to</p>
        <p class="client">{{client_full_name}}</p>
        <p>{{property_address}}</p>
        <p>Service date: {{service_date}}</p>
      </section>

      <section class="services" aria-label="Services">
        <p class="label">Services</p>
        {{line_items}}
      </section>

      <section class="sums">
        <p>Subtotal</p>
        <p class="amount">{{subtotal}}</p>
        <p>GST ({{gst_percent}}%)</p>
        <p class="amount">{{gst_amount}}</p>
        <p class="due">Total due (CAD)</p>
        <p class="amount due">{{total_due}}</p>
      </section>

      <section class="pay">
        <p>Please send payment to <a href="mailto:{{invoice_email}}">{{invoice_email}}</a></p>
      </section>

      <footer class="thanks">
        <p>Thank you for looking after your home with {{company_name}}.</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Maids in Pink', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Invoice {{invoice_number}}</title>
    <style>
      /* Maids in Pink invoice (invented for local development, not Finance-approved).
         Design: centred letterhead, serif type, dotted rules, a soft pink ground and a boxed total.
         No assets. Motif colour: magenta. */

      :root {
        --magenta-700: #a21caf;
        --magenta-300: #f0abfc;
        --blush: #fdf4fb;
        --ink: #3b1f36;
        --muted: #7d5a74;
        --font-serif: Georgia, 'Times New Roman', Times, serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 32px 16px;
        background: var(--blush);
        color: var(--ink);
        font-family: var(--font-serif);
        font-size: 16px;
        line-height: 1.6;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .invoice {
        max-width: 620px;
        margin: 0 auto;
        background: #fff;
        padding: 40px 44px 44px;
        border: 1px solid var(--magenta-300);
      }

      p {
        margin: 0;
      }

      .letterhead {
        text-align: center;
      }

      .letterhead .company {
        font-size: 26px;
        font-style: italic;
        color: var(--magenta-700);
      }

      .letterhead .tagline {
        margin-top: 2px;
        font-size: 13px;
        color: var(--muted);
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }

      .dots {
        margin: 22px 0;
        border: 0;
        border-top: 2px dotted var(--magenta-300);
      }

      .meta {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px 24px;
        text-align: center;
      }

      .meta div {
        flex: 1 1 180px;
      }

      .meta .label {
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--muted);
      }

      .meta .value {
        font-size: 17px;
      }

      .bill {
        margin-top: 26px;
        text-align: center;
      }

      .bill .client {
        font-size: 19px;
        font-weight: bold;
      }

      .bill p + p {
        color: var(--muted);
      }

      /* Multi-line text, one "name: price" per line. Line breaks are kept. */
      .services {
        margin-top: 26px;
        padding: 0 8px;
        white-space: pre-line;
        overflow-wrap: anywhere;
        text-align: center;
      }

      .sums {
        margin: 26px auto 0;
        max-width: 300px;
        border: 1px solid var(--magenta-700);
        padding: 14px 18px;
      }

      .sums div {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 3px 0;
        font-variant-numeric: lining-nums tabular-nums;
      }

      .sums .due {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid var(--magenta-700);
        font-size: 19px;
        font-weight: bold;
        color: var(--magenta-700);
      }

      .pay {
        margin-top: 28px;
        text-align: center;
        font-size: 15px;
        overflow-wrap: anywhere;
      }

      .pay a {
        color: var(--magenta-700);
      }

      .thanks {
        margin-top: 30px;
        text-align: center;
        font-style: italic;
        color: var(--muted);
      }

      @media (max-width: 480px) {
        body {
          padding: 0;
        }

        .invoice {
          padding: 28px 20px;
          border: 0;
        }
      }

      @media print {
        @page {
          size: Letter;
          margin: 0.5in;
        }

        body {
          padding: 0;
          background: #fff;
        }
      }
    </style>
  </head>
  <body>
    <main class="invoice">
      <header class="letterhead">
        <p class="company">{{company_name}}</p>
        <p class="tagline">Invoice</p>
      </header>

      <hr class="dots" />

      <section class="meta">
        <div>
          <p class="label">Invoice no.</p>
          <p class="value">{{invoice_number}}</p>
        </div>
        <div>
          <p class="label">Date</p>
          <p class="value">{{date_today}}</p>
        </div>
        <div>
          <p class="label">Service date</p>
          <p class="value">{{service_date}}</p>
        </div>
      </section>

      <section class="bill">
        <p class="label">Billed to</p>
        <p class="client">{{client_full_name}}</p>
        <p>{{property_address}}</p>
      </section>

      <section class="services" aria-label="Services">{{line_items}}</section>

      <section class="sums">
        <div><span>Subtotal</span><span>{{subtotal}}</span></div>
        <div><span>GST ({{gst_percent}}%)</span><span>{{gst_amount}}</span></div>
        <div class="due"><span>Total due (CAD)</span><span>{{total_due}}</span></div>
      </section>

      <section class="pay">
        <p>Payment to <a href="mailto:{{invoice_email}}">{{invoice_email}}</a></p>
      </section>

      <footer class="thanks">
        <p>With thanks, {{company_name}}</p>
      </footer>
    </main>
  </body>
</html>
$html$),
  ('Diamond MIP', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Invoice {{invoice_number}}</title>
    <style>
      /* Diamond MIP invoice (invented for local development, not Finance-approved).
         Design: full-width navy header band with a diamond mark, two-column details, a navy total strip,
         monospaced figures for amounts. No assets. Motif colour: blue. */

      :root {
        --blue-800: #1e3a8a;
        --blue-600: #2563eb;
        --blue-100: #dbeafe;
        --slate: #334155;
        --slate-light: #64748b;
        --rule: #cbd5e1;
        --font-sans: 'Helvetica Neue', Helvetica, Arial, system-ui, sans-serif;
        --font-mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 0 0 32px;
        background: #f1f5f9;
        color: var(--slate);
        font-family: var(--font-sans);
        font-size: 15px;
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .invoice {
        max-width: 680px;
        margin: 24px auto 0;
        background: #fff;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
      }

      p {
        margin: 0;
      }

      .band {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 12px 24px;
        padding: 26px 32px;
        background: var(--blue-800);
        color: #fff;
      }

      .band .mark {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 20px;
        font-weight: 700;
        letter-spacing: 0.02em;
      }

      .band .diamond {
        color: var(--blue-100);
        font-size: 22px;
      }

      .band .doc {
        text-align: right;
        font-size: 13px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--blue-100);
      }

      .band .doc strong {
        display: block;
        margin-top: 2px;
        font-family: var(--font-mono);
        font-size: 18px;
        letter-spacing: 0;
        text-transform: none;
        color: #fff;
      }

      .details {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px 32px;
        padding: 26px 32px;
        border-bottom: 1px solid var(--rule);
      }

      .details .label {
        margin-bottom: 4px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--blue-600);
      }

      .details .client {
        font-size: 17px;
        font-weight: 700;
        color: var(--slate);
      }

      .details .muted {
        color: var(--slate-light);
      }

      /* Multi-line text, one "name: price" per line. Line breaks are kept. */
      .services {
        padding: 22px 32px;
        white-space: pre-line;
        overflow-wrap: anywhere;
        font-family: var(--font-mono);
        font-size: 14px;
      }

      .services .label {
        margin-bottom: 8px;
        font-family: var(--font-sans);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--blue-600);
      }

      .totals {
        margin: 0 32px;
        border-top: 1px solid var(--rule);
        padding: 14px 0 0;
        font-family: var(--font-mono);
        font-size: 14px;
      }

      .totals .row {
        display: flex;
        justify-content: space-between;
        padding: 3px 0;
      }

      .strip {
        margin-top: 18px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 16px 32px;
        background: var(--blue-600);
        color: #fff;
        font-weight: 700;
      }

      .strip .amount {
        font-family: var(--font-mono);
        font-size: 20px;
        white-space: nowrap;
      }

      .pay {
        padding: 20px 32px;
        overflow-wrap: anywhere;
      }

      .pay a {
        color: var(--blue-600);
        font-weight: 700;
      }

      .thanks {
        padding: 0 32px 26px;
        color: var(--slate-light);
        font-size: 13px;
      }

      @media (max-width: 480px) {
        .invoice {
          margin-top: 0;
        }

        .details {
          grid-template-columns: 1fr;
        }
      }

      @media print {
        @page {
          size: Letter;
          margin: 0.5in;
        }

        body {
          padding: 0;
          background: #fff;
        }

        .invoice {
          box-shadow: none;
        }
      }
    </style>
  </head>
  <body>
    <main class="invoice">
      <header class="band">
        <p class="mark"><span class="diamond" aria-hidden="true">&#9670;</span> {{company_name}}</p>
        <p class="doc">Invoice<strong>{{invoice_number}}</strong></p>
      </header>

      <section class="details">
        <div>
          <p class="label">Billed to</p>
          <p class="client">{{client_full_name}}</p>
          <p class="muted">{{property_address}}</p>
        </div>
        <div>
          <p class="label">Dates</p>
          <p>Issued: {{date_today}}</p>
          <p>Service: {{service_date}}</p>
        </div>
      </section>

      <section class="services" aria-label="Services">
        <p class="label">Services</p>{{line_items}}
      </section>

      <section class="totals">
        <div class="row"><span>Subtotal</span><span>{{subtotal}}</span></div>
        <div class="row"><span>GST ({{gst_percent}}%)</span><span>{{gst_amount}}</span></div>
      </section>

      <section class="strip">
        <span>Total due (CAD)</span>
        <span class="amount">{{total_due}}</span>
      </section>

      <section class="pay">
        <p>Pay by email to <a href="mailto:{{invoice_email}}">{{invoice_email}}</a></p>
      </section>

      <footer class="thanks">
        <p>{{company_name}}. Thank you for your business.</p>
      </footer>
    </main>
  </body>
</html>
$html$)
) as v (company_name, template)
join public.companies c on c.name = v.company_name
on conflict (company_id, variant, version) do nothing;
