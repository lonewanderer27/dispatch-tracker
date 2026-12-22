-- Local development seed: invoice template styles. NEVER run against a hosted project.

-- The Tidy Team's four general invoice styles (classic, modern, two-tone, bold-header) plus its
-- Maids in Pink billed-to template (company_billed_to_id = b0000000-0000-0000-0000-000000000003),
-- each version 1, approved (draft = false) and not locked. Each page is a verbatim copy of
-- supabase/seeds/invoice_templates/*.html, which is the file to edit; the Deno test
-- supabase/functions/render-invoice/templates.test.ts fails when a copy here differs from its file.
-- Runs after 21_invoice_templates.sql and before 23_invoices.sql, so the seeded invoice billed to
-- Maids in Pink can use its billed-to template. A locked row is left as it is.
-- Fixed ids keep open browser tabs and seeded invoices valid across `supabase db reset`.
-- Safe to run more than once.
insert into public.invoice_templates as t (id, company_id, company_billed_to_id, variant, version, draft, template)
select v.id::uuid, 'b0000000-0000-0000-0000-000000000001', v.company_billed_to_id, v.variant, 1, false, v.template
from (values
  ('21000000-0000-0000-0000-000000000001', 'classic', null::uuid, $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team invoice, Classic default style (T3C-S86). Matches the TTC client invoice
         layout: crest logo and issuer block top-left, INVOICE title and number top-right, Bill To
         and dates row, solid black line-item header bar, clean totals, stacked Notes and Terms and
         Conditions. No scripts; font and logo load from {{assets_url}}. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --ink: #111111;
        --muted: #555555;
        --rule: #dcdcdc;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 7mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--ink);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.45;
      }

      p,
      h1,
      h2 {
        margin: 0;
      }

      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        padding: var(--pad);
        background: #fff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
      }

      .head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--gap);
      }

      .issuer-block {
        max-width: 58%;
      }

      .logo {
        display: block;
        max-width: 54mm;
        max-height: 44mm;
      }

      .sender {
        color: var(--ink);
        font-size: 10.5pt;
        font-weight: 700;
      }

      .logo + .sender {
        margin-top: 3mm;
      }

      .issuer-block p:not(.sender) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        font-size: 28pt;
        font-weight: 400;
        letter-spacing: 0.02em;
        line-height: 1.05;
        text-transform: uppercase;
      }

      .inv-number {
        margin-top: 1.5mm;
        font-size: 10pt;
        font-variant-numeric: tabular-nums;
      }

      .inv-number strong {
        font-weight: 700;
      }

      .details-row {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--gap);
        margin-top: 9mm;
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .party .label {
        color: var(--muted);
        font-size: 9.5pt;
      }

      .party .name {
        margin-top: 0.5mm;
        font-size: 12pt;
        font-weight: 500;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta {
        text-align: right;
      }

      .meta p {
        display: flex;
        justify-content: flex-end;
        gap: 4mm;
      }

      .meta span:first-child {
        color: var(--muted);
      }

      .meta span:last-child {
        min-width: 30mm;
        font-variant-numeric: tabular-nums;
      }

      .lines {
        width: 100%;
        margin-top: 6mm;
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 2.2mm 2.5mm;
        background: var(--ink);
        color: #fff;
        font-size: 9.5pt;
        font-weight: 500;
        text-align: left;
      }

      .lines td {
        padding: 3mm 2.5mm;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines tbody tr:last-child td {
        border-bottom: 1.5px solid var(--ink);
      }

      .lines th.idx,
      .lines td.idx {
        width: 8%;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }

      .lines .desc {
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 15%;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty,
      .lines td.qty {
        width: 10%;
      }

      .summary {
        display: flex;
        justify-content: flex-end;
        margin-top: 4mm;
        break-inside: avoid;
      }

      .summary > div {
        width: 44%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1.5mm 2.5mm;
        font-weight: 400;
      }

      .totals th {
        color: var(--muted);
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--ink);
        font-size: 11pt;
        font-weight: 700;
      }

      .extras {
        margin-top: 10mm;
      }

      .extras > div + div {
        margin-top: 6mm;
      }

      .extras > div {
        break-inside: avoid;
      }

      .extras .label {
        color: var(--muted);
        font-size: 10pt;
        font-weight: 500;
      }

      .extras .text {
        margin-top: 1.5mm;
        color: var(--ink);
        font-size: 9.5pt;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }

      @page {
        size: A4;
        margin: 14mm 0;
      }

      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          padding: var(--pad) var(--pad) 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .head,
        .details-row {
          flex-direction: column;
          align-items: flex-start;
        }

        .issuer-block {
          max-width: 100%;
        }

        .title,
        .meta {
          text-align: left;
        }

        .meta p {
          justify-content: flex-start;
        }

        .summary > div {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="head">
        <div class="issuer-block">
          {{#has_logo}}
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="title">
          <h1>Invoice</h1>
          <p class="inv-number"><strong>Invoice #:</strong> {{#invoice_number}}{{invoice_number}}{{/invoice_number}}{{^invoice_number}}Assigned on save{{/invoice_number}}</p>
        </div>
      </header>

      <section class="details-row">
        <div class="party">
          <p class="label">Bill To:</p>
          <p class="name">{{billing_name}}</p>
          {{#billing_address}}
          <p>{{billing_address}}</p>
          {{/billing_address}} {{#billing_email}}
          <p>{{billing_email}}</p>
          {{/billing_email}} {{#billing_contact_no}}
          <p>{{billing_contact_no}}</p>
          {{/billing_contact_no}}
        </div>
        <div class="meta">
          <p><span>Invoice Date:</span> <span>{{date_today}}</span></p>
          {{#due_date}}
          <p><span>Due date:</span> <span>{{due_date}}</span></p>
          {{/due_date}}
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="idx" scope="col">#</th>
            <th class="desc" scope="col">Item Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="idx">{{position}}</td>
            <td class="desc">{{description}}</td>
            <td class="num qty">{{quantity}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Sub Total</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">TOTAL</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        <div>
          <p class="label">Notes</p>
          {{#notes}}
          <p class="text">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text">It was great doing business with you!</p>
          <p class="text">Business No.: 750172363<br />License No.: 750172363-RT0001</p>
          {{/notes}}
        </div>
        {{^voided}}
        <div class="terms_and_conditions">
          <p class="label">Terms and Conditions</p>
          {{#terms_and_conditions}}
          <p class="text">{{terms_and_conditions}}</p>
          {{/terms_and_conditions}} {{^terms_and_conditions}}
          <p class="text">Please make the payment by the due date.</p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
      </section>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
$html$),
  ('21000000-0000-0000-0000-000000000002', 'modern', null::uuid, $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team invoice, Modern style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 22mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      /* Notes and terms and conditions. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .sheet {
        padding: var(--pad);
      }

      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: 4mm var(--gap);
      }

      .sender {
        font-size: 13pt;
        font-weight: 600;
      }

      .logo + .sender {
        margin-top: 2mm;
      }

      .head h1 {
        font-size: 24pt;
        font-weight: 700;
        letter-spacing: -0.01em;
        line-height: 1;
        text-transform: uppercase;
      }

      .bar {
        height: 2mm;
        margin-top: 4mm;
        border-radius: 1mm;
        background: var(--accent);
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: var(--gap);
        margin-top: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .party-right {
        text-align: right;
      }

      .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-top: var(--gap);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 2px solid var(--accent);
        color: var(--accent);
      }

      @media print {
        .sheet {
          padding: var(--pad) var(--pad) 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header>
        <div class="head">
          <div>
            {{#has_logo}}
            <img class="logo" src="{{assets_url}}/logo.png" alt="" />
            {{/has_logo}}
            <p class="sender">{{company_name}}</p>
          </div>
          <h1>Invoice</h1>
        </div>
        <div class="bar"></div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="party party-right">
          <p class="label">Bill to</p>
          <p class="name">{{billing_name}}</p>
          {{#billing_address}}
          <p>{{billing_address}}</p>
          {{/billing_address}} {{#billing_email}}
          <p>{{billing_email}}</p>
          {{/billing_email}} {{#billing_contact_no}}
          <p>{{billing_contact_no}}</p>
          {{/billing_contact_no}}
        </div>
      </section>

      <section class="meta">
        <p><span>Invoice #:</span> <span>{{invoice_number}}</span></p>
        <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
        {{#due_date}}
        <p><span>Due date:</span> <span>{{due_date}}</span></p>
        {{/due_date}}
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="desc" scope="col">Description</th>
            <th class="num qty" scope="col">Qty</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="desc">{{description}}</td>
            <td class="num">{{quantity}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num amount">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST ({{gst_percent}}%)</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        <div>
          <p class="label">Notes</p>
          {{#notes}}
          <p class="text">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text">It was great doing business with you!</p>
          <p class="text">Business No.: 750172363<br />License No.: 750172363-RT0001</p>
          {{/notes}}
        </div>
        {{^voided}}
        <div class="terms_and_conditions">
          <p class="label">Terms and Conditions</p>
          {{#terms_and_conditions}}
          <p class="text">{{terms_and_conditions}}</p>
          {{/terms_and_conditions}} {{^terms_and_conditions}}
          <p class="text">Please make the payment by the due date.</p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
      </section>

      <footer class="foot">
        <p>Thank you for choosing {{company_name}}.</p>
      </footer>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
$html$),
  ('21000000-0000-0000-0000-000000000003', 'two-tone', null::uuid, $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team invoice, Two-Tone style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 22mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      /* Notes and terms and conditions. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .band {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4mm var(--gap);
        padding: 12mm var(--pad) 10mm;
        background: var(--tint);
      }

      .sender {
        font-size: 13pt;
        font-weight: 600;
      }

      .logo + .sender {
        margin-top: 2mm;
      }

      .band .brand p:not(.sender) {
        color: var(--muted);
      }

      .band .right {
        text-align: right;
      }

      .band h1 {
        color: var(--accent);
        font-size: 24pt;
        font-weight: 700;
        letter-spacing: -0.01em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .band .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-top: 2mm;
      }

      .content {
        padding: var(--gap) var(--pad) var(--pad);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .panel {
        padding: 4mm 5mm;
        border-radius: 3mm;
        background: var(--tint);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 1px solid var(--rule-strong);
        color: var(--accent);
      }

      @media print {
        .content {
          padding-bottom: 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="band">
        <div class="brand">
          {{#has_logo}}
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="right">
          <h1>Invoice</h1>
          <div class="meta">
            <p><span>Invoice #:</span> <span>{{invoice_number}}</span></p>
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </div>
      </header>

      <div class="content">
        <section>
          <div class="party">
            <p class="label">Bill to</p>
            <p class="name">{{billing_name}}</p>
            {{#billing_address}}
            <p>{{billing_address}}</p>
            {{/billing_address}} {{#billing_email}}
            <p>{{billing_email}}</p>
            {{/billing_email}} {{#billing_contact_no}}
            <p>{{billing_contact_no}}</p>
            {{/billing_contact_no}}
          </div>
        </section>

        <table class="lines">
          <thead>
            <tr>
              <th class="desc" scope="col">Description</th>
              <th class="num qty" scope="col">Qty</th>
              <th class="num" scope="col">Rate</th>
              <th class="num" scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {{#lines}}
            <tr>
              <td class="desc">{{description}}</td>
              <td class="num">{{quantity}}</td>
              <td class="num">{{unit_price}}</td>
              <td class="num amount">{{amount}}</td>
            </tr>
            {{/lines}}
          </tbody>
        </table>

        <section class="summary">
          <div class="panel">
            <table class="totals">
              <tbody>
                <tr>
                  <th scope="row">Subtotal</th>
                  <td>{{subtotal}}</td>
                </tr>
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                {{#tip}}
                <tr>
                  <th scope="row">Tip</th>
                  <td>{{tip}}</td>
                </tr>
                {{/tip}}
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          <div>
            <p class="label">Notes</p>
            {{#notes}}
            <p class="text">{{notes}}</p>
            {{/notes}} {{^notes}}
            <p class="text">It was great doing business with you!</p>
            <p class="text">Business No.: 750172363<br />License No.: 750172363-RT0001</p>
            {{/notes}}
          </div>
          {{^voided}}
          <div class="terms_and_conditions">
            <p class="label">Terms and Conditions</p>
            {{#terms_and_conditions}}
            <p class="text">{{terms_and_conditions}}</p>
            {{/terms_and_conditions}} {{^terms_and_conditions}}
            <p class="text">Please make the payment by the due date.</p>
            {{/terms_and_conditions}}
          </div>
          {{/voided}}
        </section>

        <footer class="foot">
          <p>Thank you for choosing {{company_name}}.</p>
        </footer>

        {{#voided}}
        <p class="void">Void</p>
        {{/voided}}
      </div>
    </main>
  </body>
</html>
$html$),
  ('21000000-0000-0000-0000-000000000004', 'bold-header', null::uuid, $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team invoice, Bold Header style (T3C-F79). One standalone page: Mustache placeholders,
         no scripts, no external files except the company asset folder (the base element below points at
         it, so the font and the logo load from there). Colours are the brand tokens of
         docs/architecture/0010-Branding.md. A missing font falls back to system fonts and a missing logo
         leaves the company name. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --accent: #b61f47;
        --accent-dark: #79112d;
        --tint: #f8e9ed;
        --text: #3e2318;
        --muted: #6b402f;
        --rule: #e6d9d3;
        --rule-strong: #cdb9b0;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 8mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.5;
      }

      p,
      h1,
      h2,
      dl,
      dd {
        margin: 0;
      }

      a {
        color: var(--accent);
      }

      /* The sheet: an A4 page on screen, the whole printable width in print. */
      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(62, 35, 24, 0.18);
      }

      .logo {
        display: block;
        max-width: 60mm;
        max-height: 22mm;
      }

      .label {
        color: var(--muted);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .name {
        margin-top: 1mm;
        font-size: 11pt;
        font-weight: 600;
      }

      .party p:not(.label):not(.name) {
        color: var(--muted);
        overflow-wrap: anywhere;
      }

      .meta p {
        display: flex;
        gap: 3mm;
      }

      .meta span:first-child {
        color: var(--muted);
        font-weight: 500;
      }

      .meta span:last-child {
        font-variant-numeric: tabular-nums;
      }

      /* Invoice lines. The header row repeats on every printed page; a row never splits. */
      .lines {
        width: 100%;
        margin-top: var(--gap);
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 0 0 2mm;
        color: var(--accent);
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-align: left;
        text-transform: uppercase;
      }

      .lines td {
        padding: 2.2mm 0;
        border-bottom: 1px solid var(--rule);
        vertical-align: top;
      }

      .lines .desc {
        padding-right: 4mm;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 16%;
        padding-left: 2mm;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.qty {
        width: 10%;
      }

      .lines td.amount {
        font-weight: 600;
      }

      /* Totals on the right. Never split across pages. */
      .summary {
        display: flex;
        align-items: flex-start;
        justify-content: flex-end;
        gap: var(--gap);
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .summary > div:last-child {
        width: 50%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1mm 0;
        color: var(--muted);
        font-weight: 400;
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2.5mm;
        color: var(--text);
        font-weight: 600;
      }

      .totals .grand td {
        font-size: 14pt;
        font-weight: 700;
      }

      /* Notes and terms and conditions. Each block brings its own top margin, so none leaves a gap. */
      .extras {
        display: flex;
        gap: var(--gap);
      }

      .extras > div {
        flex: 1 1 0;
        min-width: 0;
        margin-top: var(--gap);
        break-inside: avoid;
      }

      .extras p:last-child {
        margin-top: 1mm;
        overflow-wrap: anywhere;
      }

      .extras .text {
        white-space: pre-line;
      }

      .foot {
        margin-top: var(--gap);
        padding-top: 4mm;
        border-top: 1px solid var(--rule);
        color: var(--muted);
        font-size: 9pt;
        text-align: center;
        break-inside: avoid;
      }

      /* A void invoice carries a large mark on every printed page. */
      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }
      .band {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4mm var(--gap);
        padding: 12mm var(--pad);
        background: var(--accent);
        color: #fff;
      }

      .band .logo {
        padding: 1.5mm;
        border-radius: 2mm;
        background: #fff;
      }

      .sender {
        font-size: 13pt;
        font-weight: 600;
      }

      .logo + .sender {
        margin-top: 2mm;
      }

      .band .right {
        text-align: right;
      }

      .band .word {
        font-size: 26pt;
        font-weight: 700;
        letter-spacing: 0.2em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .band .right p:last-child {
        margin-top: 1mm;
        opacity: 0.9;
      }

      .content {
        padding: var(--gap) var(--pad) var(--pad);
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
      }

      .lines th {
        padding: 2mm;
        background: var(--accent);
        color: #fff;
      }

      .lines td.desc {
        padding-left: 2mm;
      }

      .lines td.amount {
        padding-right: 2mm;
      }

      .totals th,
      .totals td {
        padding-right: 3mm;
        padding-left: 3mm;
      }

      .totals .grand th,
      .totals .grand td {
        padding-top: 2mm;
        padding-bottom: 2mm;
        background: var(--tint);
        color: var(--accent-dark);
      }

      .totals .grand th {
        border-radius: 1.5mm 0 0 1.5mm;
      }

      .totals .grand td {
        border-radius: 0 1.5mm 1.5mm 0;
      }

      @media print {
        .content {
          padding-bottom: 0;
        }
      }
      @page {
        size: A4;
        margin: 14mm 0;
      }

      /* The first page has no top margin, so a band at the top of the sheet reaches the paper edge. */
      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .parties,
        .extras,
        .summary {
          flex-direction: column;
        }

        .summary > div:last-child {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="band">
        <div>
          {{#has_logo}}
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          {{/has_logo}}
          <p class="sender">{{company_name}}</p>
          {{#company_billing_name}}
          <p>{{company_billing_name}}</p>
          {{/company_billing_name}}
          {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="right">
          <p class="word">Invoice</p>
        </div>
      </header>

      <div class="content">
        <section class="parties">
          <div class="party">
            <p class="label">Bill to</p>
            <p class="name">{{billing_name}}</p>
            {{#billing_address}}
            <p>{{billing_address}}</p>
            {{/billing_address}} {{#billing_email}}
            <p>{{billing_email}}</p>
            {{/billing_email}} {{#billing_contact_no}}
            <p>{{billing_contact_no}}</p>
            {{/billing_contact_no}}
          </div>
          <div class="meta">
            <p><span>Invoice #:</span> <span>{{invoice_number}}</span></p>
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </section>

        <table class="lines">
          <thead>
            <tr>
              <th class="desc" scope="col">Description</th>
              <th class="num qty" scope="col">Qty</th>
              <th class="num" scope="col">Rate</th>
              <th class="num" scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {{#lines}}
            <tr>
              <td class="desc">{{description}}</td>
              <td class="num">{{quantity}}</td>
              <td class="num">{{unit_price}}</td>
              <td class="num amount">{{amount}}</td>
            </tr>
            {{/lines}}
          </tbody>
        </table>

        <section class="summary">
          <div>
            <table class="totals">
              <tbody>
                <tr>
                  <th scope="row">Subtotal</th>
                  <td>{{subtotal}}</td>
                </tr>
                <tr>
                  <th scope="row">GST ({{gst_percent}}%)</th>
                  <td>{{gst_amount}}</td>
                </tr>
                {{#tip}}
                <tr>
                  <th scope="row">Tip</th>
                  <td>{{tip}}</td>
                </tr>
                {{/tip}}
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          <div>
            <p class="label">Notes</p>
            {{#notes}}
            <p class="text">{{notes}}</p>
            {{/notes}} {{^notes}}
            <p class="text">It was great doing business with you!</p>
            <p class="text">Business No.: 750172363<br />License No.: 750172363-RT0001</p>
            {{/notes}}
          </div>
          {{^voided}}
          <div class="terms_and_conditions">
            <p class="label">Terms and Conditions</p>
            {{#terms_and_conditions}}
            <p class="text">{{terms_and_conditions}}</p>
            {{/terms_and_conditions}} {{^terms_and_conditions}}
            <p class="text">Please make the payment by the due date.</p>
            {{/terms_and_conditions}}
          </div>
          {{/voided}}
        </section>

        <footer class="foot">
          <p>Thank you for choosing {{company_name}}.</p>
        </footer>

        {{#voided}}
        <p class="void">Void</p>
        {{/voided}}
      </div>
    </main>
  </body>
</html>
$html$),
  ('21000000-0000-0000-0000-000000000005', 'classic', 'b0000000-0000-0000-0000-000000000003'::uuid, $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_title}}</title>
    <style>
      /* The Tidy Team -> Maids in Pink invoice template (T3C-S86 / T3C-S106). Matches the MIP partner
         invoice layout: coral-pink wordmark and tagline top-left, bold INVOICE top-right, two-column
         Billed To and From blocks, pink-header black-bordered line table (Date / Customer, Service
         Address, Hours, Rate, Amount), Total Manpower Hours + optional Tip + pink TOTAL DUE bar,
         PAYMENT TERMS with invoice reference, and partner-rate notes. */

      @font-face {
        font-family: Figtree;
        src: url('Figtree-Variable.woff2') format('woff2');
        font-weight: 300 900;
        font-display: swap;
      }

      :root {
        --pink: #ed4b73;
        --ink: #222222;
        --border: #111111;
        --muted: #4a4a4a;
        --ground: #f7f7f7;
        --void: #b3260b;
        --pad: 16mm;
        --gap: 7mm;
        --font: Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        background: var(--ground);
        color: var(--ink);
        font-family: var(--font);
        font-size: 10pt;
        line-height: 1.45;
      }

      p,
      h1,
      h2 {
        margin: 0;
      }

      .sheet {
        position: relative;
        width: 210mm;
        max-width: 100%;
        min-height: 297mm;
        margin: 24px auto;
        padding: var(--pad);
        background: #fff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
      }

      .head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--gap);
      }

      .brand-name {
        color: var(--pink);
        font-size: 14.5pt;
        font-weight: 700;
        letter-spacing: 0.02em;
        line-height: 1.25;
        text-transform: uppercase;
      }

      .tagline {
        margin-top: 1mm;
        color: var(--muted);
        font-size: 9pt;
      }

      .title {
        text-align: right;
      }

      .doc-title {
        color: #2b2b2b;
        font-size: 34pt;
        font-weight: 800;
        letter-spacing: 0.02em;
        line-height: 1;
        text-transform: uppercase;
      }

      .inv-number {
        margin-top: 1.5mm;
        font-size: 10pt;
        font-variant-numeric: tabular-nums;
      }

      .parties {
        display: flex;
        justify-content: space-between;
        gap: 10mm;
        margin-top: var(--gap);
      }

      .party {
        flex: 1 1 0;
        min-width: 0;
      }

      .pink-label {
        color: var(--pink);
        font-size: 10pt;
        font-weight: 500;
      }

      .bill-name {
        margin-top: 1.5mm;
        font-size: 16pt;
        font-weight: 700;
      }

      .from-name {
        margin-top: 1.5mm;
        font-size: 11pt;
        font-weight: 700;
      }

      .party p:not(.pink-label):not(.bill-name):not(.from-name) {
        color: var(--muted);
        font-size: 9.5pt;
        overflow-wrap: anywhere;
      }

      .meta {
        margin-top: 2mm;
      }

      .meta p {
        color: var(--muted);
        font-size: 9.5pt;
        font-variant-numeric: tabular-nums;
      }

      .lines {
        width: 100%;
        margin-top: 6mm;
        border-collapse: collapse;
        table-layout: fixed;
      }

      .lines thead {
        display: table-header-group;
      }

      .lines tr {
        break-inside: avoid;
      }

      .lines th {
        padding: 2.5mm 3mm;
        border: 1px solid var(--border);
        background: var(--pink);
        color: var(--border);
        font-size: 9.5pt;
        font-weight: 700;
        text-align: center;
      }

      .lines td {
        padding: 2.5mm 3mm;
        border: 1px solid var(--border);
        vertical-align: middle;
      }

      .lines .date-customer {
        width: 24%;
        text-align: left;
        overflow-wrap: anywhere;
      }

      .lines .line-date {
        color: var(--muted);
        font-size: 9pt;
        font-variant-numeric: tabular-nums;
      }

      .lines .line-customer {
        font-weight: 600;
      }

      .lines .address {
        width: 36%;
        text-align: left;
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .lines .num {
        width: 14.5%;
        text-align: center;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .lines th.hours,
      .lines td.hours {
        width: 11%;
      }

      .summary {
        display: flex;
        justify-content: flex-end;
        margin-top: 6mm;
        break-inside: avoid;
      }

      .summary > div {
        width: 48%;
      }

      .totals {
        width: 100%;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }

      .totals th,
      .totals td {
        padding: 1.5mm 3mm;
        font-weight: 400;
      }

      .totals th {
        color: var(--ink);
        text-align: left;
      }

      .totals td {
        text-align: right;
        white-space: nowrap;
      }

      .totals .grand th,
      .totals .grand td {
        padding: 2mm 3mm;
        background: var(--pink);
        color: #fff;
        font-size: 11.5pt;
        font-weight: 700;
      }

      .extras {
        margin-top: 9mm;
      }

      .extras > div + div {
        margin-top: 6mm;
      }

      .extras > div {
        break-inside: avoid;
      }

      .terms-heading {
        color: var(--pink);
        font-size: 10pt;
        font-weight: 700;
        text-transform: uppercase;
      }

      .thanks-heading {
        color: var(--pink);
        font-size: 13pt;
        font-weight: 700;
      }

      .extras .text {
        margin-top: 1.5mm;
        font-size: 10pt;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .notes-body {
        font-weight: 700;
      }

      .void {
        position: fixed;
        top: 45%;
        left: 50%;
        z-index: 1;
        padding: 2mm 10mm;
        border: 2mm solid var(--void);
        border-radius: 4mm;
        color: var(--void);
        font-size: 72pt;
        font-weight: 800;
        letter-spacing: 0.15em;
        opacity: 0.25;
        pointer-events: none;
        text-transform: uppercase;
        transform: translate(-50%, -50%) rotate(-24deg);
      }

      @page {
        size: A4;
        margin: 14mm 0;
      }

      @page :first {
        margin-top: 0;
      }

      @media print {
        body {
          background: #fff;
        }

        .sheet {
          width: auto;
          max-width: none;
          min-height: 0;
          margin: 0;
          padding: var(--pad) var(--pad) 0;
          box-shadow: none;
        }
      }

      @media (max-width: 600px) {
        :root {
          --pad: 6mm;
          --gap: 6mm;
        }

        .sheet {
          min-height: 0;
          margin: 0;
        }

        .head,
        .parties {
          flex-direction: column;
        }

        .summary > div {
          width: 100%;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <header class="head">
        <div>
          <p class="brand-name">{{company_name}}</p>
          <p class="tagline">Professional &bull; Reliable &bull; Insured</p>
        </div>
        <div class="title">
          <h1 class="doc-title">Invoice</h1>
          <p class="inv-number"><strong>Invoice #:</strong> {{#invoice_number}}{{invoice_number}}{{/invoice_number}}{{^invoice_number}}Assigned on save{{/invoice_number}}</p>
        </div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="pink-label">Billed To :</p>
          <p class="bill-name">{{billing_name}}</p>
          {{#billing_address}}
          <p>{{billing_address}}</p>
          {{/billing_address}} {{#billing_email}}
          <p>{{billing_email}}</p>
          {{/billing_email}} {{#billing_contact_no}}
          <p>{{billing_contact_no}}</p>
          {{/billing_contact_no}}
          <div class="meta">
            <p><span>Invoice date:</span> <span>{{date_today}}</span></p>
            {{#due_date}}
            <p><span>Due date:</span> <span>{{due_date}}</span></p>
            {{/due_date}}
          </div>
        </div>
        <div class="party">
          <p class="pink-label">From :</p>
          <p class="from-name">{{company_name}}</p>
          {{#company_address}}
          <p>{{company_address}}</p>
          {{/company_address}} {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}} {{#invoice_email}}
          <p>{{invoice_email}}</p>
          {{/invoice_email}}
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="date-customer" scope="col">Date / Customer</th>
            <th class="address" scope="col">Service Address</th>
            <th class="num hours" scope="col">Hours</th>
            <th class="num" scope="col">Rate</th>
            <th class="num" scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr>
            <td class="date-customer">
              {{#service_date}}<div class="line-date">{{service_date}}</div>{{/service_date}}{{#customer_name}}<div class="line-customer">{{customer_name}}</div>{{/customer_name}}{{^service_date}}{{^customer_name}}{{description}}{{/customer_name}}{{/service_date}}
            </td>
            <td class="address">{{service_address}}</td>
            <td class="num hours">{{hours}}</td>
            <td class="num">{{unit_price}}</td>
            <td class="num">{{amount}}</td>
          </tr>
          {{/lines}}
        </tbody>
      </table>

      <section class="summary">
        <div>
          <table class="totals">
            <tbody>
              <tr>
                <th scope="row">Total Manpower Hours</th>
                <td>{{total_hours}}</td>
              </tr>
              <tr>
                <th scope="row">Subtotal</th>
                <td>{{subtotal}}</td>
              </tr>
              <tr>
                <th scope="row">GST {{gst_percent}}%</th>
                <td>{{gst_amount}}</td>
              </tr>
              {{#tip}}
              <tr>
                <th scope="row">Tip</th>
                <td>{{tip}}</td>
              </tr>
              {{/tip}}
              <tr class="grand">
                <th scope="row">TOTAL DUE</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{^voided}}
        <div class="terms_and_conditions">
          <p class="terms-heading">Payment Terms</p>
          {{#terms_and_conditions}}
          <p class="text">{{terms_and_conditions}}</p>
          {{/terms_and_conditions}} {{^terms_and_conditions}}
          <p class="text">
            Payment is due upon receipt. Please reference invoice
            <strong>{{#invoice_number}}{{invoice_number}}{{/invoice_number}}{{^invoice_number}}Assigned on save{{/invoice_number}}</strong>
            with payment.
          </p>
          {{/terms_and_conditions}}
        </div>
        {{/voided}}
        <div>
          <p class="thanks-heading">Thank you for your business!</p>
          {{#notes}}
          <p class="text notes-body">{{notes}}</p>
          {{/notes}} {{^notes}}
          <p class="text notes-body">
            This invoice reflects the regular-cleaning partner rate of $30.00 and move-in / move-out
            cleaning partner rate of $32.00 per manpower hour. GST has been added.
          </p>
          {{/notes}}
        </div>
      </section>

      {{#voided}}
      <p class="void">Void</p>
      {{/voided}}
    </main>
  </body>
</html>
$html$)
) as v (id, variant, company_billed_to_id, template)
on conflict (company_id, company_billed_to_id, variant, version) do update
  set template = excluded.template
  where not t.locked and t.template is distinct from excluded.template;
