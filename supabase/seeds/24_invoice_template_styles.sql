-- Local development seed: invoice template styles. NEVER run against a hosted project.

-- The Tidy Team's four invoice styles (T3C-F79): classic, modern, two-tone and bold-header, each version 1,
-- approved (draft = false) and not locked. Each page is a verbatim copy of
-- supabase/seeds/invoice_templates/tidy-team-<variant>.html, which is the file to edit; the Deno test
-- supabase/functions/render-invoice/templates.test.ts fails when a copy here differs from its file.
-- Runs after 21_invoice_templates.sql (which made the classic row with the older page) and 23_invoices.sql
-- (whose demo invoices use that row): the classic row gets the new page, the other three are inserted.
-- A locked row is left as it is. Safe to run more than once.
insert into public.invoice_templates as t (company_id, variant, version, draft, template)
select 'b0000000-0000-0000-0000-000000000001', v.variant, 1, false, v.template
from (values
  ('classic', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
    <style>
      /* The Tidy Team invoice, Classic style (T3C-F79). One standalone page: Mustache placeholders,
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
        --paid: #0b6b7a;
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
        max-height: 16mm;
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

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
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

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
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
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--gap);
      }

      .sender {
        margin-top: 2mm;
        color: var(--accent);
        font-size: 13pt;
        font-weight: 600;
      }

      .title {
        text-align: right;
      }

      .title h1 {
        font-size: 22pt;
        font-weight: 600;
        letter-spacing: -0.01em;
        line-height: 1.1;
        text-transform: uppercase;
      }

      .title p {
        margin-top: 1mm;
        color: var(--muted);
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
        margin-top: var(--gap);
      }

      .lines th {
        border-bottom: 2px solid var(--rule-strong);
      }

      .totals .grand th,
      .totals .grand td {
        border-top: 2px solid var(--accent);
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
      <header class="head">
        <div>
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
        </div>
        <div class="title">
          <h1>Invoice</h1>
          <p>{{invoice_number}}</p>
        </div>
      </header>

      <section class="parties">
        <div class="party">
          <p class="label">From</p>
          <p class="name">{{company_name}}</p>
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
          <p class="name">{{client_full_name}}</p>
          {{#bill_to_address}}
          <p>{{bill_to_address}}</p>
          {{/bill_to_address}} {{#bill_to_email}}
          <p>{{bill_to_email}}</p>
          {{/bill_to_email}} {{#bill_to_contact_no}}
          <p>{{bill_to_contact_no}}</p>
          {{/bill_to_contact_no}}
        </div>
      </section>

      <section class="meta">
        <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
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
        {{#paid}}
        <div class="paid">
          <p class="stamp">Paid</p>
          <p>
            Paid on {{paid_on}}{{#payment_method}} by
            {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
            {{payment_reference}}{{/payment_reference}}.
          </p>
        </div>
        {{/paid}}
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
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{#notes}}
        <div>
          <p class="label">Notes</p>
          <p class="text">{{notes}}</p>
        </div>
        {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
        <div>
          <p class="label">Payment</p>
          <p>
            Please send your payment to
            <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
            {{due_date}}{{/due_date}}.
          </p>
        </div>
        {{/invoice_email}}{{/voided}}{{/paid}}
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
  ('modern', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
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
        --paid: #0b6b7a;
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
        max-height: 16mm;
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

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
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

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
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
            <img class="logo" src="{{assets_url}}/logo.png" alt="" />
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
          <p class="name">{{client_full_name}}</p>
          {{#bill_to_address}}
          <p>{{bill_to_address}}</p>
          {{/bill_to_address}} {{#bill_to_email}}
          <p>{{bill_to_email}}</p>
          {{/bill_to_email}} {{#bill_to_contact_no}}
          <p>{{bill_to_contact_no}}</p>
          {{/bill_to_contact_no}}
        </div>
      </section>

      <section class="meta">
        <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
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
        {{#paid}}
        <div class="paid">
          <p class="stamp">Paid</p>
          <p>
            Paid on {{paid_on}}{{#payment_method}} by
            {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
            {{payment_reference}}{{/payment_reference}}.
          </p>
        </div>
        {{/paid}}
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
              <tr class="grand">
                <th scope="row">Total (CAD)</th>
                <td>{{total_due}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="extras">
        {{#notes}}
        <div>
          <p class="label">Notes</p>
          <p class="text">{{notes}}</p>
        </div>
        {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
        <div>
          <p class="label">Payment</p>
          <p>
            Please send your payment to
            <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
            {{due_date}}{{/due_date}}.
          </p>
        </div>
        {{/invoice_email}}{{/voided}}{{/paid}}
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
  ('two-tone', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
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
        --paid: #0b6b7a;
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
        max-height: 16mm;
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

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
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

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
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
        margin-top: 2mm;
        font-size: 13pt;
        font-weight: 600;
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
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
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
            <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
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
            <p class="name">{{client_full_name}}</p>
            {{#bill_to_address}}
            <p>{{bill_to_address}}</p>
            {{/bill_to_address}} {{#bill_to_email}}
            <p>{{bill_to_email}}</p>
            {{/bill_to_email}} {{#bill_to_contact_no}}
            <p>{{bill_to_contact_no}}</p>
            {{/bill_to_contact_no}}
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
          {{#paid}}
          <div class="paid">
            <p class="stamp">Paid</p>
            <p>
              Paid on {{paid_on}}{{#payment_method}} by
              {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
              {{payment_reference}}{{/payment_reference}}.
            </p>
          </div>
          {{/paid}}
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
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          {{#notes}}
          <div>
            <p class="label">Notes</p>
            <p class="text">{{notes}}</p>
          </div>
          {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
          <div>
            <p class="label">Payment</p>
            <p>
              Please send your payment to
              <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
              {{due_date}}{{/due_date}}.
            </p>
          </div>
          {{/invoice_email}}{{/voided}}{{/paid}}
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
  ('bold-header', $html$<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="{{assets_url}}/" />
    <title>{{invoice_number}}</title>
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
        --paid: #0b6b7a;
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
        max-height: 16mm;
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

      /* Totals on the right, the paid stamp (when paid) on the left. Never split across pages. */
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

      .paid {
        margin-right: auto;
        color: var(--paid);
        break-inside: avoid;
      }

      .stamp {
        display: inline-block;
        padding: 1mm 4mm;
        border: 0.8mm solid var(--paid);
        border-radius: 1.5mm;
        font-size: 18pt;
        font-weight: 800;
        letter-spacing: 0.12em;
        line-height: 1.2;
        text-transform: uppercase;
        transform: rotate(-6deg);
      }

      .paid p:last-child {
        margin-top: 2mm;
        max-width: 70mm;
        overflow-wrap: anywhere;
      }

      /* Notes and payment details. Each block brings its own top margin, so none leaves a gap. */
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
        border-radius: 1.5mm;
        background: #fff;
      }

      .sender {
        margin-top: 2mm;
        font-size: 13pt;
        font-weight: 600;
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
          <img class="logo" src="{{assets_url}}/logo.png" alt="" />
          <p class="sender">{{company_name}}</p>
          {{#company_contact_no}}
          <p>{{company_contact_no}}</p>
          {{/company_contact_no}}
        </div>
        <div class="right">
          <p class="word">Invoice</p>
          <p>{{invoice_number}}</p>
        </div>
      </header>

      <div class="content">
        <section class="parties">
          <div class="party">
            <p class="label">Bill to</p>
            <p class="name">{{client_full_name}}</p>
            {{#bill_to_address}}
            <p>{{bill_to_address}}</p>
            {{/bill_to_address}} {{#bill_to_email}}
            <p>{{bill_to_email}}</p>
            {{/bill_to_email}} {{#bill_to_contact_no}}
            <p>{{bill_to_contact_no}}</p>
            {{/bill_to_contact_no}}
          </div>
          <div class="meta">
            <p><span>Invoice number:</span> <span>{{invoice_number}}</span></p>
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
          {{#paid}}
          <div class="paid">
            <p class="stamp">Paid</p>
            <p>
              Paid on {{paid_on}}{{#payment_method}} by
              {{payment_method}}{{/payment_method}}{{#payment_reference}}, reference
              {{payment_reference}}{{/payment_reference}}.
            </p>
          </div>
          {{/paid}}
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
                <tr class="grand">
                  <th scope="row">Total (CAD)</th>
                  <td>{{total_due}}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="extras">
          {{#notes}}
          <div>
            <p class="label">Notes</p>
            <p class="text">{{notes}}</p>
          </div>
          {{/notes}} {{^paid}}{{^voided}}{{#invoice_email}}
          <div>
            <p class="label">Payment</p>
            <p>
              Please send your payment to
              <a href="mailto:{{invoice_email}}">{{invoice_email}}</a>{{#due_date}} by
              {{due_date}}{{/due_date}}.
            </p>
          </div>
          {{/invoice_email}}{{/voided}}{{/paid}}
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
$html$)
) as v (variant, template)
on conflict (company_id, variant, version) do update
  set template = excluded.template
  where not t.locked and t.template is distinct from excluded.template;
