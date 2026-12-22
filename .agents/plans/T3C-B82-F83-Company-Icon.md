# T3C-B82, T3C-F83 Company icons in invoice templates

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. **Run this plan after `.claude/plans/T3C-S84-Remove-Total-Home-Care.md` is implemented** (Step 0 checks that `total-home-care.html` is already gone). Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte. Note any pre-existing changes in `git status --short` (for example `package.json`, `deno.lock` or untracked plans) and never stage or overwrite them.

## User stories

- **T3C-B82** (Invoice Templates / Company Icon, Highest): As developer, I should be able to store the company image in the template.
- **T3C-F83** (Invoice Templates / Company Icon, Highest): As operations, I should see the company logo in the invoices templates.

## Acceptance criteria (QA)

1. **Storage seed (`invoice-assets`):** `supabase/config.jsonc` declares `storage.buckets."invoice-assets"` (`public: true`, `5MiB`, allowed MIME types matching `0055_invoice_templates.sql`) with `objects_path: "./seeds/invoice_assets"`. Running `supabase start` or `supabase db reset --yes` uploads:
   - `b0000000-0000-0000-0000-000000000001/logo.png` (The Tidy Team crest, `512x512` PNG)
   - `b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2` (brand variable font)
   - `b0000000-0000-0000-0000-000000000003/logo.png` (Maids in Pink monogram, `512x512` PNG)
2. **Company without an icon:** Diamond MIP (`b0000000-0000-0000-0000-000000000004`) has no `logo.png` file in `supabase/seeds/invoice_assets/` for now.
3. **Browser-reachable asset URLs out of the box:** When `ASSETS_PUBLIC_URL` is not set and `SUPABASE_URL` inside the local edge-runtime container is `http://kong:8000`, `render-invoice` rewrites `http://kong:8000` to `http://127.0.0.1:54321` so the browser loads logos and fonts without manual `supabase/functions/.env` configuration. Hosted URLs (`https://<ref>.supabase.co`) and an explicit `ASSETS_PUBLIC_URL` continue to work unchanged.
4. **Missing-icon check (`{{#has_logo}}`):** `render-invoice` checks `db.storage.from('invoice-assets').list(issuerId, { limit: 100, search: 'logo.png' })` for an exact `logo.png` match and passes `has_logo` (`boolean`) to Mustache (`RenderInput.hasLogo`). If `logo.png` is absent (or if Storage returns an error), `has_logo` is `false` and the invoice still renders `200 OK`.
5. **All 6 seeded templates adjust cleanly when `has_logo` is `false`:**
   - The Tidy Team's four styles (`classic`, `modern`, `two-tone`, `bold-header`) wrap `<img class="logo" src="{{assets_url}}/logo.png" alt="" />` in `{{#has_logo}} … {{/has_logo}}`, size `.logo` up to `22mm` tall (`60mm` max width, with `1.5mm` white padding on `bold-header`), and apply the `2mm` top gap on `.sender` only via `.logo + .sender`. When `has_logo` is `false`, no `<img>` element is emitted, no white plate or gap appears, and no 404 image request is made.
   - `maids-in-pink.html` renders its centred circular logo (`max-width: 72px; max-height: 72px`) inside `{{#has_logo}}` above the company name, and collapses cleanly when `has_logo` is `false`.
   - `diamond-mip.html` renders its logo on a rounded white plate inside `{{#has_logo}}`, and falls back to `{{^has_logo}}<span class="diamond" aria-hidden="true">&#9670;</span>{{/has_logo}}` while Diamond MIP has no icon.
6. **Seeds and tests stay in sync:** `24_invoice_template_styles.sql` matches the four `tidy-team-*.html` files byte for byte; `21_invoice_templates.sql` matches `maids-in-pink.html` and `diamond-mip.html` byte for byte; Deno tests (`pnpm test:fn`) and pgTAP tests (`pnpm test:db`) verify both `hasLogo: true` and `hasLogo: false` as well as the seeded `storage.objects` rows.

## Why

`0055_invoice_templates.sql` created the public `invoice-assets` bucket and `0018-Invoice-Templates.md` specified `<company uuid>/logo.png` and `Figtree-Variable.woff2`, with the explicit note: _"There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. The code that renders an invoice must check."_ Until now, three gaps prevented company logos from working smoothly:

1. No files were seeded into `invoice-assets` (`supabase/config.jsonc` had `storage.buckets` commented out), and the subcontractor templates had no logo slot.
2. Locally, `render-invoice` runs inside Docker where `SUPABASE_URL` is `http://kong:8000`, which the host browser cannot resolve unless `ASSETS_PUBLIC_URL` was manually configured.
3. Templates emitted `<img class="logo" src="{{assets_url}}/logo.png" alt="" />` unconditionally, causing 404 Storage requests and stray header spacing (or an empty white box on `bold-header`) whenever a company—such as Diamond MIP—does not yet have an icon.

## Facts (verified 2026-12-18)

1. Verified at commit `89cc503` on `feat/T3C-B73-F74-F75-F76-F77-F78-F79-F80-F81-Invoices` alongside `.claude/plans/T3C-S84-Remove-Total-Home-Care.md`. **This plan runs immediately after `T3C-S84`** (which removes Total Home Care and `supabase/seeds/invoice_templates/total-home-care.html`). Working tree has local uncommitted changes in `package.json`, `deno.lock` and `.claude/plans/T3C-NNN-Job-List-Search-Sort-Notes-Show.md`, plus untracked `.claude/plans/`, `.claude/pr/`, `e2e/demo/` and `playwright.demo.config.ts`. None of those dirty files are touched by this plan.
2. Seeded companies after `T3C-S84` (`supabase/seeds/02_companies.sql`):
   - `b0000000-0000-0000-0000-000000000001` — `The Tidy Team`
   - `b0000000-0000-0000-0000-000000000003` — `Maids in Pink`
   - `b0000000-0000-0000-0000-000000000004` — `Diamond MIP`
3. Owner-supplied source assets on disk:
   - Maids in Pink icon: `/Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_0_1797527354155.png` (`2000x2000` RGBA PNG, transparent background, visible circle bounding box `(452,451)-(1548,1548)`, SHA-256 `11fb65b0266519ecf0f70f790537e86a93c9fafbc3f175863d659a3930bd2540`).
   - The Tidy Team icon: `/Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_1_1797527354155.png` (`1500x1500` RGBA PNG, transparent background, visible crest bounding box `(12,4)-(1484,1471)`, SHA-256 `5413775533159a91ffcd34638057e6db0116feb191fbaa02b42a59808499953d`).
   - Brand variable font: `src/shared/brand/fonts/Figtree-Variable.woff2` (20 KB, SHA-256 `4ba7d3d096695818fe0686be4f1e82c6b05134e18a22260336130335027462dd`).
4. `supabase/migrations/0055_invoice_templates.sql:75-98` creates bucket `invoice-assets` (`public = true`, `file_size_limit = 5242880`, `allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'font/woff2', 'font/woff']`) and policy `invoice_asset_files_select` allowing `authenticated` callers with `has_permission('invoice_templates', 'read')` (User, Admin, Super Admin) to read `storage.objects` in `invoice-assets`.
5. Supabase CLI `3.4.0` (`package.json:63`, `.github/workflows/ci.yml:99`) resolves `storage.buckets.<name>.objects_path` relative to `supabase/` (`path.join(workdir, "supabase", objects_path)`) and sniffs `image/png` and `font/woff2` from the first 512 bytes. `supabase start` seeds buckets with `promptless: true`; `supabase db reset` prompts `[Y/n]` when overwriting an existing bucket's properties in an interactive TTY unless passed `--yes`. `.github/workflows/ci.yml:109` currently runs `supabase db reset` without `--yes`.
6. `supabase/config.jsonc:12` sets `api.port = 54321`. Lines `163-171` hold the commented `"buckets"` example under `"storage"`. Line `15` exposes only `["public", "graphql_public"]` via PostgREST, so `storage.objects` is queried from edge functions via the Storage API (`db.storage.from('invoice-assets').list(...)`), not PostgREST.
7. `supabase/functions/render-invoice/index.ts:43-46` defines `assetsBaseUrl(companyId)`. Lines `145-196` define `loadSaved`; lines `205-281` define `loadDraft`. Both run with the caller's `Authorization` header (`defaultDb`, lines `285-290`).
8. `supabase/functions/render-invoice/view.ts:20-50` defines `RenderInput` (`assetsUrl: string` at line 49). Lines `94-135` define `buildView(input)` (`assets_url: input.assetsUrl` at line 131). Only files inside `supabase/functions/render-invoice/` import `RenderInput`.
9. `supabase/functions/render-invoice/index.test.ts:68-83` defines `fakeDb(tables, rpcResult)` without a `storage` property. `supabase/functions/render-invoice/view.test.ts:14-47` defines `input()`.
10. `supabase/seeds/invoice_templates/tidy-team-{classic,modern,two-tone,bold-header}.html` all set `.logo { display: block; max-width: 60mm; max-height: 16mm; }` (lines `79-83`) and render `<img class="logo" src="{{assets_url}}/logo.png" alt="" />` unconditionally (lines `387`, `389`, `383`, `419`). `classic` (line `279`), `two-tone` (line `278`) and `bold-header` (line `284`) put `margin-top: 2mm` directly on `.sender`; `bold-header` (lines `278-281`) styles `.band .logo { border-radius: 1.5mm; background: #fff; }`.
11. `supabase/seeds/invoice_templates/{maids-in-pink,diamond-mip}.html` match their blocks in `supabase/seeds/21_invoice_templates.sql` byte for byte and have no logo slots (`total-home-care.html` is deleted by `T3C-S84`). `diamond-mip.html:235` (`<p class="label">Services</p>{{line_items}}`) currently fails Prettier; wrapping it fixes Prettier for all 6 template files.
12. `supabase/seeds/21_invoice_templates.sql:9` begins `insert into public.invoice_templates (company_id, template, draft, version)` and ends `on conflict (company_id, variant, version) do nothing;`.
13. `supabase/functions/render-invoice/templates.test.ts:206-210` asserts every `src`/`href` attribute in a Tidy Team template matches `/^(\{\{assets_url\}\}\/|mailto:\{\{invoice_email\}\}$)/`, and lines `229-241` assert `24_invoice_template_styles.sql` holds all four Tidy Team HTML files unchanged.
14. `supabase/tests/database/invoice_templates_seed.test.sql:5` runs `select plan(14);` after `db:reset` (6 seeded templates total after `T3C-S84`: four for The Tidy Team and one each for Maids in Pink and Diamond MIP).

## Decisions already made (do not reopen)

- **Branch & ordering:** implement `.claude/plans/T3C-S84-Remove-Total-Home-Care.md` first so its 39-file removal lands cleanly, then branch `feat/T3C-B82-F83-Company-Icon` directly from `feat/T3C-S84-Remove-Total-Home-Care` (or `main` if `T3C-S84` has already merged).
- **Keep assets in `invoice-assets` Storage (`0018`), seeded locally via `config.jsonc`:** commit prepared assets under `supabase/seeds/invoice_assets/<company_id>/` and point `storage.buckets."invoice-assets".objects_path` at `"./seeds/invoice_assets"`. No schema migration is needed: `0055_invoice_templates.sql` already created the bucket and its RLS policies.
- **Resize committed seed PNGs to `512x512`:** The Tidy Team's crest (`1500x1500`, 3.2 MB) is resized to `512x512` (~495 KB, >500 DPI at `22mm` print size). Maids in Pink's monogram (`2000x2000`, 1.1 MB) is centre-cropped to `1140x1140` first to remove its 450 px transparent outer margin, then resized to `512x512` (~234 KB). Both keep full RGBA transparency.
- **Leave Diamond MIP without `logo.png` for now:** `b0000000-0000-0000-0000-000000000004` gets no file in `supabase/seeds/invoice_assets/`. Its template still receives a `{{#has_logo}}` slot (with `{{^has_logo}}` keeping its `◆` diamond mark) so dropping `logo.png` into its folder later works without any code or template change.
- **Never trust request headers to build `assets_url`:** `assetsBaseUrl` maps `^http://kong:8000(?=/|$)` to `http://127.0.0.1:54321` from `SUPABASE_URL` when `ASSETS_PUBLIC_URL` is unset/blank. It never reads `Host` or `X-Forwarded-Host`, avoiding header-spoofing risks inside the invoice preview iframe.
- **Check Storage in `render-invoice` and degrade gracefully:** `hasCompanyLogo` calls `db.storage.from('invoice-assets').list(companyId, { limit: 100, search: 'logo.png' })` and checks `file.name === 'logo.png'` (exact match, so `other-logo.png` cannot match). Any Storage error returns `false` so invoice rendering still succeeds without an icon instead of returning HTTP 500.
- **Do not touch `package.json`:** `package.json` has an unrelated local uncommitted change (`demo` script). Pass `--yes` directly in `.github/workflows/ci.yml` and in database reset gates (`pnpm exec supabase db reset --yes && pnpm db:types`).

### Open questions (do not block)

- **Diamond MIP icon:** When a PNG icon is ready for Diamond MIP (`b0000000-0000-0000-0000-000000000004`), save it as `supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000004/logo.png` (locally) or upload to `invoice-assets/<company uuid>/logo.png` in Studio (hosted). No SQL or code change is required.
- **Hosted (UAT / prod) Storage upload:** `supabase db push --remote` pushes SQL migrations, not Storage objects (`0015`). On UAT, upload `<uat company uuid>/logo.png` and `Figtree-Variable.woff2` once in Supabase Studio (`Storage -> invoice-assets`) using UAT's company UUIDs.

## Out of scope

- An in-app logo upload field on Company Create/Edit or an invoice template HTML editor UI.
- A logo image file for Diamond MIP.
- Database migrations (`0055_invoice_templates.sql` already created `invoice-assets` and its permissions) or `src/` React changes (`InvoiceFrame` and `renderInvoice` already display `{ html }` from the edge function).
- New Playwright e2e tests (keep the lean e2e suite small per `0012`; template rendering and Storage seed rows are covered by Deno and pgTAP tests).

## Steps

### Phase 1: Storage seed and `render-invoice` missing-logo check (`T3C-B82`)

#### Step 0. Branch and preconditions

```bash
test ! -f supabase/seeds/invoice_templates/total-home-care.html && echo "T3C-S84 is in place"
git checkout -b feat/T3C-B82-F83-Company-Icon
shasum -a 256 \
  src/shared/brand/fonts/Figtree-Variable.woff2 \
  /Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_0_1797527354155.png \
  /Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_1_1797527354155.png
docker ps --format '{{.Names}}' | grep supabase_db_dispatch-tracker
deno --version | head -n 1
```

**Expect:**

- `T3C-S84 is in place` (**if missing, stop and report: run `.claude/plans/T3C-S84-Remove-Total-Home-Care.md` first**)
- new branch `feat/T3C-B82-F83-Company-Icon` checked out
- the three SHA-256 sums match Fact 3 (`4ba7d3d0...`, `11fb65b0...`, `54137755...`)
- `supabase_db_dispatch-tracker` (if not running, run `pnpm db:start` and repeat)
- `deno 2.`

**Otherwise stop and report.**

#### Step 1. Seeded Storage assets, `supabase/config.jsonc` and CI reset flag

Prepare the seeded `invoice-assets` directory with The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, and Maids in Pink's `logo.png` (leaving Diamond MIP without `logo.png`):

```bash
mkdir -p \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001 \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003

cp src/shared/brand/fonts/Figtree-Variable.woff2 \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2

cp /Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_1_1797527354155.png \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/logo.png
sips -Z 512 supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/logo.png >/dev/null

cp /Users/lonewanderer27/.gemini/antigravity-cli/brain/958a5b99-df44-4f8d-90d5-471950aa6fbe/.user_uploaded/uploaded_media_0_1797527354155.png \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003/logo.png
sips --cropToHeightWidth 1140 1140 \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003/logo.png >/dev/null
sips -Z 512 supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003/logo.png >/dev/null
```

In `supabase/config.jsonc` (anchor line `    "file_size_limit": "50MiB",`), find:

```jsonc
// Uncomment to configure local storage buckets
// "buckets": {
//   "images": {
//     "public": false,
//     "file_size_limit": "50MiB",
//     "allowed_mime_types": ["image/png", "image/jpeg"],
//     "objects_path": "./images"
//   }
// },
```

Replace with:

```jsonc
    // Local seed files for the invoice-assets bucket (0055_invoice_templates.sql, 0018). Paths are
    // relative to supabase/, so each <company uuid>/ folder under supabase/seeds/invoice_assets/ is
    // uploaded to invoice-assets/<company uuid>/ on `supabase start` and `supabase db reset --yes`.
    "buckets": {
      "invoice-assets": {
        "public": true,
        "file_size_limit": "5MiB",
        "allowed_mime_types": [
          "image/png",
          "image/jpeg",
          "image/webp",
          "image/gif",
          "font/woff2",
          "font/woff"
        ],
        "objects_path": "./seeds/invoice_assets"
      }
    },
```

In `.github/workflows/ci.yml` (anchor line `      - name: Reset DB and check generated types for drift`), find:

```yaml
- name: Reset DB and check generated types for drift
  run: |
    supabase db reset
    supabase gen types typescript --local > src/types/database.types.ts
```

Replace with:

```yaml
- name: Reset DB and check generated types for drift
  run: |
    supabase db reset --yes
    supabase gen types typescript --local > src/types/database.types.ts
```

**Gate:**

```bash
sips -g pixelWidth -g pixelHeight \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/logo.png \
  supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003/logo.png
pnpm exec supabase seed buckets --yes
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' \
  http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/b0000000-0000-0000-0000-000000000001/logo.png
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' \
  http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' \
  http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/b0000000-0000-0000-0000-000000000003/logo.png
curl -s -o /dev/null -w '%{http_code}\n' \
  http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/b0000000-0000-0000-0000-000000000004/logo.png
pnpm exec prettier --check supabase/config.jsonc .github/workflows/ci.yml
```

**Expect:** both PNGs report `pixelWidth: 512` and `pixelHeight: 512`; `supabase seed buckets --yes` uploads the three files; the first three `curl` checks print `200 image/png`, `200 font/woff2` and `200 image/png`; the fourth (Diamond MIP) prints `400`; Prettier exits `0`. **Otherwise stop and report.**

#### Step 2. `render-invoice` local URL rewrite and `has_logo` check

In `supabase/functions/render-invoice/view.ts` (anchor line `  assetsUrl: string`), find:

```ts
  // Where the company's asset folder is served from, without a trailing slash.
  assetsUrl: string
}
```

Replace with:

```ts
  // Where the company's asset folder is served from, without a trailing slash.
  assetsUrl: string
  // True when invoice-assets/<company id>/logo.png exists in Storage.
  hasLogo: boolean
}
```

In `supabase/functions/render-invoice/view.ts` (anchor line `    assets_url: input.assetsUrl,`), find:

```ts
    voided: input.voided,
    assets_url: input.assetsUrl,
    property_address: '',
```

Replace with:

```ts
    voided: input.voided,
    assets_url: input.assetsUrl,
    has_logo: input.hasLogo,
    property_address: '',
```

In `supabase/functions/render-invoice/view.test.ts` (anchor line `    assetsUrl: 'http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/abc',`), find:

```ts
    assetsUrl: 'http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/abc',
    ...overrides,
  }
}
```

Replace with:

```ts
    assetsUrl: 'http://127.0.0.1:54321/storage/v1/object/public/invoice-assets/abc',
    hasLogo: true,
    ...overrides,
  }
}
```

In `supabase/functions/render-invoice/view.test.ts` (anchor line `  assertEquals(view.voided, false)`), find:

```ts
  assertEquals(view.voided, false)
  assertEquals((view.lines as unknown[]).length, 2)
})
```

Replace with:

```ts
  assertEquals(view.voided, false)
  assertEquals(view.has_logo, true)
  assertEquals((view.lines as unknown[]).length, 2)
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
```

In `supabase/functions/render-invoice/index.ts` (anchor line `export function assetsBaseUrl(companyId: string): string {`), find:

```ts
export function assetsBaseUrl(companyId: string): string {
  const base = Deno.env.get('ASSETS_PUBLIC_URL') ?? Deno.env.get('SUPABASE_URL') ?? ''
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/invoice-assets/${companyId}`
}
```

Replace with:

```ts
const LOGO_FILE = 'logo.png'

export function assetsBaseUrl(companyId: string): string {
  const configured = Deno.env.get('ASSETS_PUBLIC_URL')?.trim()
  const raw =
    configured && configured.length > 0 ? configured : (Deno.env.get('SUPABASE_URL') ?? '')
  // Inside the local edge-runtime container SUPABASE_URL is http://kong:8000, which the browser on
  // the host cannot resolve; map it to the local API gateway (supabase/config.jsonc api.port).
  const base = raw
    .replace(/^http:\/\/kong:8000(?=\/|$)/, 'http://127.0.0.1:54321')
    .replace(/\/$/, '')
  return `${base}/storage/v1/object/public/invoice-assets/${companyId}`
}

async function hasCompanyLogo(db: Db, companyId: string): Promise<boolean> {
  const { data, error } = await db.storage
    .from('invoice-assets')
    .list(companyId, { limit: 100, search: LOGO_FILE })
  if (error) return false
  return (data ?? []).some((file) => file.name === LOGO_FILE)
}
```

In `supabase/functions/render-invoice/index.ts` (inside `loadSaved`, anchor line `  const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId)`), find:

```ts
const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId)
const issuer = await companyContact(db, issuerId)
```

Replace with:

```ts
const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId)
const issuer = await companyContact(db, issuerId)
const hasLogo = await hasCompanyLogo(db, issuerId)
```

In `supabase/functions/render-invoice/index.ts` (end of `loadSaved`, anchor line `      lines,`), find:

```ts
      lines,
      assetsUrl: assetsBaseUrl(issuerId),
    },
  }
}
```

Replace with:

```ts
      lines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
}
```

In `supabase/functions/render-invoice/index.ts` (inside `loadDraft`, anchor line `  const billTo = await loadBillTo(db, clientId, billToCompanyId)`), find:

```ts
const issuerBilling = await billingDetails(db, issuerId)
const billTo = await loadBillTo(db, clientId, billToCompanyId)
const issuer = await companyContact(db, issuerId)
```

Replace with:

```ts
const issuerBilling = await billingDetails(db, issuerId)
const billTo = await loadBillTo(db, clientId, billToCompanyId)
const issuer = await companyContact(db, issuerId)
const hasLogo = await hasCompanyLogo(db, issuerId)
```

In `supabase/functions/render-invoice/index.ts` (end of `loadDraft`, anchor line `      assetsUrl: assetsBaseUrl(issuerId),`), find:

```ts
      })),
      assetsUrl: assetsBaseUrl(issuerId),
    },
  }
}
```

Replace with:

```ts
      })),
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
}
```

In `supabase/functions/render-invoice/index.test.ts` (anchor line `import { handler } from './index.ts'`), find:

```ts
import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { handler } from './index.ts'
```

Replace with:

```ts
import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { assetsBaseUrl, handler } from './index.ts'
```

In `supabase/functions/render-invoice/index.test.ts` (anchor line `function fakeDb(tables: Record<string, unknown>, rpcResult?: unknown) {`), find:

```ts
function fakeDb(tables: Record<string, unknown>, rpcResult?: unknown) {
  return () =>
    ({
      from(table: string) {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
        }
        return chain
      },
      rpc: async () => ({ data: rpcResult, error: null }),
    }) as never
}
```

Replace with:

```ts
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
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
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
```

In `supabase/functions/render-invoice/index.test.ts` (at the end of the file, anchor line `    assertEquals((await res.json()).html, '[][]')`), find:

```ts
    assertEquals((await res.json()).html, '[][]')
  },
)
```

Replace with:

```ts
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
```

Also update `input()` in `supabase/functions/render-invoice/templates.test.ts` right away so `deno test` compiles cleanly in this phase (Step 6 adds the new template assertions):

In `supabase/functions/render-invoice/templates.test.ts` (anchor line `    assetsUrl: ASSETS,`), find:

```ts
    lines: makeLines(1),
    assetsUrl: ASSETS,
    ...overrides,
  }
}
```

Replace with:

```ts
    lines: makeLines(1),
    assetsUrl: ASSETS,
    hasLogo: true,
    ...overrides,
  }
}
```

**Gate:**

```bash
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/render-invoice/view.test.ts supabase/functions/render-invoice/index.test.ts supabase/functions/render-invoice/templates.test.ts
pnpm exec prettier --check supabase/functions/render-invoice/view.ts supabase/functions/render-invoice/view.test.ts supabase/functions/render-invoice/index.ts supabase/functions/render-invoice/index.test.ts supabase/functions/render-invoice/templates.test.ts
```

**Expect:** all Deno tests pass (`0 failed`) and Prettier exits `0`. **Otherwise stop and report.**

**Commits for Phase 1:** 1 (`chore(db)`) and 2 (`feat(functions)`).

---

### Phase 2: Company logos and missing-logo adjustment in invoice templates (`T3C-F83`)

#### Step 3. Update The Tidy Team's four invoice styles

In `supabase/seeds/invoice_templates/tidy-team-classic.html`:

1. Anchor line `      .logo {` — find:

```html
.logo { display: block; max-width: 60mm; max-height: 16mm; }
```

Replace with:

```html
.logo { display: block; max-width: 60mm; max-height: 22mm; }
```

2. Anchor line `      .sender {` — find:

```html
.sender { margin-top: 2mm; color: var(--accent); font-size: 13pt; font-weight: 600; }
```

Replace with:

```html
.sender { color: var(--accent); font-size: 13pt; font-weight: 600; } .logo + .sender { margin-top:
2mm; }
```

3. Anchor line `      <header class="head">` — find:

```html
<div>
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  <p class="sender">{{company_name}}</p>
</div>
```

Replace with:

```html
<div>
  {{#has_logo}}
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  {{/has_logo}}
  <p class="sender">{{company_name}}</p>
</div>
```

In `supabase/seeds/invoice_templates/tidy-team-modern.html`:

1. Anchor line `      .logo {` — find:

```html
.logo { display: block; max-width: 60mm; max-height: 16mm; }
```

Replace with:

```html
.logo { display: block; max-width: 60mm; max-height: 22mm; }
```

2. Anchor line `      .sender {` — find:

```html
.sender { font-size: 13pt; font-weight: 600; }
```

Replace with:

```html
.sender { font-size: 13pt; font-weight: 600; } .logo + .sender { margin-top: 2mm; }
```

3. Anchor line `        <div class="head">` — find:

```html
<div>
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  <p class="sender">{{company_name}}</p>
</div>
```

Replace with:

```html
<div>
  {{#has_logo}}
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  {{/has_logo}}
  <p class="sender">{{company_name}}</p>
</div>
```

In `supabase/seeds/invoice_templates/tidy-team-two-tone.html`:

1. Anchor line `      .logo {` — find:

```html
.logo { display: block; max-width: 60mm; max-height: 16mm; }
```

Replace with:

```html
.logo { display: block; max-width: 60mm; max-height: 22mm; }
```

2. Anchor line `      .sender {` — find:

```html
.sender { margin-top: 2mm; font-size: 13pt; font-weight: 600; }
```

Replace with:

```html
.sender { font-size: 13pt; font-weight: 600; } .logo + .sender { margin-top: 2mm; }
```

3. Anchor line `      <header class="band">` — find:

```html
<div class="brand">
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  <p class="sender">{{company_name}}</p>
</div>
```

Replace with:

```html
<div class="brand">
  {{#has_logo}}
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  {{/has_logo}}
  <p class="sender">{{company_name}}</p>
</div>
```

In `supabase/seeds/invoice_templates/tidy-team-bold-header.html`:

1. Anchor line `      .logo {` — find:

```html
.logo { display: block; max-width: 60mm; max-height: 16mm; }
```

Replace with:

```html
.logo { display: block; max-width: 60mm; max-height: 22mm; }
```

2. Anchor line `      .band .logo {` — find:

```html
.band .logo { border-radius: 1.5mm; background: #fff; } .sender { margin-top: 2mm; font-size: 13pt;
font-weight: 600; }
```

Replace with:

```html
.band .logo { padding: 1.5mm; border-radius: 2mm; background: #fff; } .sender { font-size: 13pt;
font-weight: 600; } .logo + .sender { margin-top: 2mm; }
```

3. Anchor line `      <header class="band">` — find:

```html
<div>
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  <p class="sender">{{company_name}}</p>
</div>
```

Replace with:

```html
<div>
  {{#has_logo}}
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  {{/has_logo}}
  <p class="sender">{{company_name}}</p>
</div>
```

**Gate:**

```bash
pnpm exec prettier --check \
  supabase/seeds/invoice_templates/tidy-team-classic.html \
  supabase/seeds/invoice_templates/tidy-team-modern.html \
  supabase/seeds/invoice_templates/tidy-team-two-tone.html \
  supabase/seeds/invoice_templates/tidy-team-bold-header.html
grep -c '{{#has_logo}}' supabase/seeds/invoice_templates/tidy-team-*.html
```

**Expect:** Prettier exits `0`; each of the four files prints `:1`. **Otherwise stop and report.**

#### Step 4. Update Maids in Pink and Diamond MIP templates

In `supabase/seeds/invoice_templates/maids-in-pink.html`:

1. Anchor line `      /* Maids in Pink invoice` — find:

```html
/* Maids in Pink invoice (invented for local development, not Finance-approved). Design: centred
letterhead, serif type, dotted rules, a soft pink ground and a boxed total. No assets. Motif colour:
magenta. */
```

Replace with:

```html
/* Maids in Pink invoice (invented for local development, not Finance-approved). Design: centred
letterhead with optional company logo, serif type, dotted rules, a soft pink ground and a boxed
total. Motif colour: magenta. */
```

2. Anchor line `      .letterhead {` — find:

```html
.letterhead { text-align: center; }
```

Replace with:

```html
.letterhead { text-align: center; } .letterhead .logo { display: block; max-width: 72px; max-height:
72px; margin: 0 auto 10px; }
```

3. Anchor line `      <header class="letterhead">` — find:

```html
<header class="letterhead">
  <p class="company">{{company_name}}</p>
  <p class="tagline">Invoice</p>
</header>
```

Replace with:

```html
<header class="letterhead">
  {{#has_logo}}
  <img class="logo" src="{{assets_url}}/logo.png" alt="" />
  {{/has_logo}}
  <p class="company">{{company_name}}</p>
  <p class="tagline">Invoice</p>
</header>
```

In `supabase/seeds/invoice_templates/diamond-mip.html`:

1. Anchor line `      /* Diamond MIP invoice` — find:

```html
/* Diamond MIP invoice (invented for local development, not Finance-approved). Design: full-width
navy header band with a diamond mark, two-column details, a navy total strip, monospaced figures for
amounts. No assets. Motif colour: blue. */
```

Replace with:

```html
/* Diamond MIP invoice (invented for local development, not Finance-approved). Design: full-width
navy header band with an optional company logo (or diamond fallback mark when no logo is uploaded),
two-column details, a navy total strip, monospaced figures for amounts. Motif colour: blue. */
```

2. Anchor line `      .band .diamond {` — find:

```html
.band .diamond { color: var(--blue-100); font-size: 22px; }
```

Replace with:

```html
.band .logo { display: block; max-width: 44px; max-height: 44px; padding: 3px; border-radius: 6px;
background: #fff; } .band .diamond { color: var(--blue-100); font-size: 22px; }
```

3. Anchor line `      <header class="band">` — find:

```html
<header class="band">
  <p class="mark"><span class="diamond" aria-hidden="true">&#9670;</span> {{company_name}}</p>
  <p class="doc">Invoice # <strong>{{invoice_number}}</strong></p>
</header>
```

Replace with:

```html
<header class="band">
  <div class="mark">
    {{#has_logo}}
    <img class="logo" src="{{assets_url}}/logo.png" alt="" />
    {{/has_logo}} {{^has_logo}}
    <span class="diamond" aria-hidden="true">&#9670;</span>
    {{/has_logo}}
    <span>{{company_name}}</span>
  </div>
  <p class="doc">Invoice # <strong>{{invoice_number}}</strong></p>
</header>
```

4. Anchor line `      <section class="services" aria-label="Services">` — find:

```html
<section class="services" aria-label="Services">
  <p class="label">Services</p>
  {{line_items}}
</section>
```

Replace with:

```html
<section class="services" aria-label="Services">
  <p class="label">Services</p>
  {{line_items}}
</section>
```

**Gate:**

```bash
pnpm exec prettier --check supabase/seeds/invoice_templates/*.html
grep -c '{{#has_logo}}' \
  supabase/seeds/invoice_templates/maids-in-pink.html \
  supabase/seeds/invoice_templates/diamond-mip.html
```

**Expect:** Prettier exits `0` for all 6 template HTML files; each of the two files prints `:1`. **Otherwise stop and report.**

#### Step 5. Sync `24_invoice_template_styles.sql` and `21_invoice_templates.sql`

First, in `supabase/seeds/21_invoice_templates.sql`, update the `insert` alias and `on conflict` clause so re-running the seed updates non-locked subcontractor rows without reverting The Tidy Team's `classic` row:

1. Anchor line `insert into public.invoice_templates (company_id, template, draft, version)` — find:

```sql
insert into public.invoice_templates (company_id, template, draft, version)
```

Replace with:

```sql
insert into public.invoice_templates as t (company_id, template, draft, version)
```

2. Anchor line `) as v (company_name, template)` — find:

```sql
) as v (company_name, template)
join public.companies c on c.name = v.company_name
on conflict (company_id, variant, version) do nothing;
```

Replace with:

```sql
) as v (company_name, template)
join public.companies c on c.name = v.company_name
on conflict (company_id, variant, version) do update
  set template = excluded.template
  where not t.locked
    and t.company_id <> 'b0000000-0000-0000-0000-000000000001'
    and t.template is distinct from excluded.template;
```

Now sync the verbatim HTML blocks in `24_invoice_template_styles.sql` and `21_invoice_templates.sql` from `supabase/seeds/invoice_templates/*.html`:

```bash
python3 - <<'PY'
import pathlib, re

seeds = pathlib.Path('supabase/seeds')

# 1. Rebuild 24_invoice_template_styles.sql from tidy-team-<variant>.html
variants = ['classic', 'modern', 'two-tone', 'bold-header']
orig24 = (seeds / '24_invoice_template_styles.sql').read_text()
header24 = orig24.split('from (values\n')[0]
footer24 = ') as v (variant, template)\n' + orig24.split(') as v (variant, template)\n')[1]
values24 = ',\n'.join(
    f"  ('{v}', $html${(seeds / 'invoice_templates' / f'tidy-team-{v}.html').read_text()}$html$)"
    for v in variants
)
(seeds / '24_invoice_template_styles.sql').write_text(f'{header24}from (values\n{values24}\n{footer24}')

# 2. Rebuild the two subcontractor blocks in 21_invoice_templates.sql
sql21 = (seeds / '21_invoice_templates.sql').read_text()
for name, slug in [
    ('Maids in Pink', 'maids-in-pink'),
    ('Diamond MIP', 'diamond-mip'),
]:
    page = (seeds / 'invoice_templates' / f'{slug}.html').read_text()
    pat = re.compile(rf"(\('{re.escape(name)}', \$html\$)[\s\S]*?(\$html\$\))")
    assert len(pat.findall(sql21)) == 1, f'missing block for {name}'
    sql21 = pat.sub(lambda m: m.group(1) + page + m.group(2), sql21, count=1)
(seeds / '21_invoice_templates.sql').write_text(sql21)
PY
```

**Gate:**

```bash
grep -c '{{#has_logo}}' supabase/seeds/24_invoice_template_styles.sql supabase/seeds/21_invoice_templates.sql
```

**Expect:** `supabase/seeds/24_invoice_template_styles.sql:4` and `supabase/seeds/21_invoice_templates.sql:2`. **Otherwise stop and report.**

#### Step 6. Deno template tests and pgTAP seed tests

In `supabase/functions/render-invoice/templates.test.ts`:

1. Anchor line `const VARIANTS = ['classic', 'modern', 'two-tone', 'bold-header']` — find:

```ts
const VARIANTS = ['classic', 'modern', 'two-tone', 'bold-header']
```

Replace with:

```ts
const VARIANTS = ['classic', 'modern', 'two-tone', 'bold-header']
const OTHER_COMPANIES: Array<[string, string]> = [
  ['Maids in Pink', 'maids-in-pink'],
  ['Diamond MIP', 'diamond-mip'],
]
```

2. At the end of `supabase/functions/render-invoice/templates.test.ts` (anchor line `  assertEquals([...blocks.keys()], VARIANTS)`), find:

```ts
  assertEquals([...blocks.keys()], VARIANTS)
  for (const variant of VARIANTS) {
    assert(blocks.get(variant) === (await readPage(variant)), `${variant} differs from its file`)
  }
})
```

Replace with:

```ts
  assertEquals([...blocks.keys()], VARIANTS)
  for (const variant of VARIANTS) {
    assert(blocks.get(variant) === (await readPage(variant)), `${variant} differs from its file`)
  }
})

for (const variant of VARIANTS) {
  Deno.test(`${variant}: omits the logo image when hasLogo is false`, async () => {
    const page = await readPage(variant)
    assertStringIncludes(renderInvoice(page, input({ hasLogo: true })), '<img class="logo"')
    const withoutLogo = renderInvoice(page, input({ hasLogo: false }))
    assert(!withoutLogo.includes('<img'), 'an img element is left when the company has no logo')
    assert(!withoutLogo.includes('{{') && !withoutLogo.includes('}}'), 'a placeholder is left')
    assertStringIncludes(text(withoutLogo), 'The Tidy Team')
  })
}

for (const [companyName, slug] of OTHER_COMPANIES) {
  Deno.test(
    `${slug}: shows the logo only when hasLogo is true and keeps seed 21 in sync`,
    async () => {
      const page = await Deno.readTextFile(new URL(`invoice_templates/${slug}.html`, SEEDS))
      const withLogo = renderInvoice(
        page,
        input({ issuer: { ...input().issuer, name: companyName }, hasLogo: true }),
      )
      assert(!withLogo.includes('{{') && !withLogo.includes('}}'), 'a placeholder is left')
      assertStringIncludes(withLogo, '<img class="logo"')
      assertStringIncludes(text(withLogo), companyName)

      const withoutLogo = renderInvoice(
        page,
        input({ issuer: { ...input().issuer, name: companyName }, hasLogo: false }),
      )
      assert(!withoutLogo.includes('{{') && !withoutLogo.includes('}}'), 'a placeholder is left')
      assert(!withoutLogo.includes('<img'), 'an img element is left when the company has no logo')
      assertStringIncludes(text(withoutLogo), companyName)
      if (slug === 'diamond-mip') {
        assert(!withLogo.includes('&#9670;'), 'diamond fallback shows alongside the logo')
        assertStringIncludes(withoutLogo, '&#9670;')
      }

      for (const [, url] of page.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
        assert(
          /^(\{\{assets_url\}\}\/|mailto:\{\{invoice_email\}\}$)/.test(url),
          `${url} leaves the folder`,
        )
      }

      const sql = await Deno.readTextFile(new URL('21_invoice_templates.sql', SEEDS))
      const blocks = new Map(
        [...sql.matchAll(/\('([^']+)', \$html\$([\s\S]*?)\$html\$\)/g)].map(([, name, html]) => [
          name,
          html,
        ]),
      )
      assert(blocks.get(companyName) === page, `${slug} differs from 21_invoice_templates.sql`)
    },
  )
}
```

In `supabase/tests/database/invoice_templates_seed.test.sql`:

1. Anchor line `select plan(14);` — find:

```sql
select plan(14);
```

Replace with:

```sql
select plan(17);
```

2. Anchor line `select * from finish();` — find:

```sql
select * from finish();
rollback;
```

Replace with:

```sql
select is(
  (select count(*) from public.invoice_templates t join public.companies c on c.id = t.company_id
    where c.name in ('The Tidy Team', 'Maids in Pink', 'Diamond MIP')
      and t.template like '%{{#has_logo}}%<img class="logo" src="{{assets_url}}/logo.png"%{{/has_logo}}%'),
  6::bigint,
  'every seeded template wraps its company logo image in {{#has_logo}}'
);

select is(
  (select array_agg(name order by name) from storage.objects
    where bucket_id = 'invoice-assets'
      and name in (
        'b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2',
        'b0000000-0000-0000-0000-000000000001/logo.png',
        'b0000000-0000-0000-0000-000000000003/logo.png'
      )),
  array[
    'b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2',
    'b0000000-0000-0000-0000-000000000001/logo.png',
    'b0000000-0000-0000-0000-000000000003/logo.png'
  ],
  'db reset seeds The Tidy Team logo and font and Maids in Pink logo into invoice-assets'
);

select is(
  (select count(*) from storage.objects
    where bucket_id = 'invoice-assets'
      and name like 'b0000000-0000-0000-0000-000000000004/%'),
  0::bigint,
  'Diamond MIP has no seeded icon file in invoice-assets'
);

select * from finish();
rollback;
```

**Gate:**

```bash
pnpm exec supabase db reset --yes && pnpm db:types
git diff --exit-code -- src/types/database.types.ts
pnpm test:db
deno test --allow-env --allow-net --allow-read --node-modules-dir=none supabase/functions/
pnpm exec prettier --check supabase/functions/render-invoice/templates.test.ts
```

**Expect:** `supabase db reset --yes` resets the DB and uploads the 3 files into `invoice-assets`; `database.types.ts` has no diff; `pnpm test:db` passes all pgTAP files (including `invoice_templates_seed.test.sql` with 17 assertions); `deno test` passes all tests; Prettier exits `0`. **Otherwise stop and report.**

**Commit for Phase 2:** 3 (`feat(db)`).

---

### Phase 3: Documentation and full gate

#### Step 7. Update architecture and layout docs

In `docs/architecture/0018-Invoice-Templates.md`:

1. Anchor line `- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function)` — find:

```md
- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`
- Date: 2026-12-04, updated 2026-12-09
```

Replace with:

```md
- Ticket: T3C-B30, changed by T3C-B73 (variants, sections and the render function) and T3C-B82/F83 (company icons and missing-logo check)
- Plan: `.claude/plans/T3C-B30-Invoice-Templates-Table.md`, `.claude/plans/T3C-B73-Invoices-Backend.md`, `.claude/plans/T3C-B82-F83-Company-Icon.md`
- Date: 2026-12-04, updated 2026-12-18
```

2. Anchor line `| `{{assets_url}}`` — find:

```md
| `{{assets_url}}` | the location of the company's asset folder, for example `{{assets_url}}/logo.png` |
| `{{#lines}} … {{/lines}}` | repeats for each invoice line, with `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
```

Replace with:

```md
| `{{assets_url}}` | the location of the company's asset folder, for example `{{assets_url}}/logo.png` |
| `{{#has_logo}} … {{/has_logo}}` | shown only when `invoice-assets/<company id>/logo.png` exists in Storage (`{{^has_logo}}` otherwise) |
| `{{#lines}} … {{/lines}}` | repeats for each invoice line, with `{{description}}`, `{{quantity}}`, `{{unit_price}}`, `{{amount}}` |
```

3. Anchor line `## What the database does not check` — find:

```md
## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. The code that renders an invoice must check.
```

Replace with:

```md
## What the database does not check

There is no foreign key to `storage.objects`: nothing proves that an asset the page refers to exists. `render-invoice` checks `invoice-assets/<company id>/` for `logo.png` through the Storage API and sets `has_logo` accordingly (falling back to `false` if absent or if Storage errors), so templates wrap `<img class="logo" src="{{assets_url}}/logo.png" alt="" />` in `{{#has_logo}}` and render cleanly with no broken image or 404 request when a company has no icon.

Locally, `supabase/config.jsonc` seeds `invoice-assets` from `supabase/seeds/invoice_assets/<company id>/` on `supabase start` and `supabase db reset --yes` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP is intentionally left without `logo.png`), and `render-invoice` maps the container-internal `http://kong:8000` `SUPABASE_URL` to `http://127.0.0.1:54321` when `ASSETS_PUBLIC_URL` is unset.
```

4. Anchor line `- The local pages are `supabase/seeds/invoice_templates/*.html`.` — find:

```md
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four styles (`tidy-team-<variant>.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when a copy differs from its file (T3C-F79).
```

Replace with:

```md
- The local pages are `supabase/seeds/invoice_templates/*.html`. The other companies' pages are copied into `21_invoice_templates.sql`; The Tidy Team's four styles (`tidy-team-<variant>.html`) are copied into `24_invoice_template_styles.sql`, and the Deno test `supabase/functions/render-invoice/templates.test.ts` fails when any copy in seed 21 or seed 24 differs from its file (T3C-F79, T3C-F83).
```

In `docs/architecture/0006-Local-Seed-Data.md` (anchor line ` 11.`24_invoice_template_styles.sql`:`), find:

```md
11. `24_invoice_template_styles.sql`: The Tidy Team's four invoice styles (`classic`, `modern`, `two-tone`, `bold-header`) from `supabase/seeds/invoice_templates/tidy-team-<variant>.html`; it gives the classic row, made by `21_invoice_templates.sql`, its new page (T3C-F79).
```

Replace with:

```md
11. `24_invoice_template_styles.sql`: The Tidy Team's four invoice styles (`classic`, `modern`, `two-tone`, `bold-header`) from `supabase/seeds/invoice_templates/tidy-team-<variant>.html`; it gives the classic row, made by `21_invoice_templates.sql`, its new page (T3C-F79).
12. `supabase/seeds/invoice_assets/<company id>/`: Storage objects uploaded into the `invoice-assets` bucket by `supabase start` and `supabase db reset --yes` via `storage.buckets."invoice-assets".objects_path` in `supabase/config.jsonc` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP has no `logo.png` so the no-icon path stays exercised, T3C-B82/F83).
```

In `docs/architecture/0022-Invoices.md` (anchor line `- The local database needs `ASSETS_PUBLIC_URL``), find:

```md
- The local database needs `ASSETS_PUBLIC_URL` in `supabase/functions/.env` for the logo and font links in a rendered page.
```

Replace with:

```md
- Locally `render-invoice` rewrites `http://kong:8000` to `http://127.0.0.1:54321` for `{{assets_url}}`; set `ASSETS_PUBLIC_URL` in `supabase/functions/.env` only when serving Storage from a non-default origin.
```

In `AGENTS.md` (anchor line `                               23_invoices, 24_invoice_template_styles`), find:

```md
                               23_invoices, 24_invoice_template_styles (The Tidy Team's four invoice styles, copied from
                               invoice_templates/tidy-team-<variant>.html)
```

Replace with:

```md
                               23_invoices, 24_invoice_template_styles (The Tidy Team's four invoice styles, copied from
                               invoice_templates/tidy-team-<variant>.html), plus invoice_assets/ (seeded into Storage bucket
                               invoice-assets via config.jsonc objects_path)
```

**Gate:**

```bash
pnpm exec prettier --write \
  docs/architecture/0018-Invoice-Templates.md \
  docs/architecture/0006-Local-Seed-Data.md \
  docs/architecture/0022-Invoices.md \
  AGENTS.md
pnpm exec prettier --check \
  docs/architecture/0018-Invoice-Templates.md \
  docs/architecture/0006-Local-Seed-Data.md \
  docs/architecture/0022-Invoices.md \
  AGENTS.md
```

**Expect:** Prettier formats the markdown tables and exits `0` on `--check`. **Otherwise stop and report.**

**Commit for Phase 3:** 4 (`docs(db)`).

#### Step 8. Full gate and manual verification

```bash
pnpm lint && pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm test:db && pnpm test:fn && pnpm test:e2e
```

**Expect:** lint, typecheck, offline Vitest, pgTAP, Deno edge-function tests and Playwright e2e all pass. **Otherwise stop and report.**

Manual verification (`pnpm dev`, after `pnpm exec supabase db reset --yes && pnpm db:types`), signed in as `admin@example.com`:

1. Open `/invoices/create`:
   - Default issuer **The Tidy Team**: the live preview iframe displays The Tidy Team crest logo and Figtree font across all four styles (**Classic**, **Modern**, **Two-Tone**, **Bold Header**, with the white rounded plate on Bold Header).
   - Switch **Issued by** to **Maids in Pink**: the preview shows Maids in Pink's circular pink `MP` logo centred above `Maids in Pink`.
   - Switch **Issued by** to **Diamond MIP**: the preview shows the navy header band with the `◆` diamond mark beside `Diamond MIP`, no broken-image icon, and DevTools Network shows zero `logo.png` 404/400 requests.
2. Open `/invoices/show/f1000000-0000-0000-0000-000000000002` (Sent invoice `TT-20261115-01`): the rendered invoice shows The Tidy Team logo, and **Print / Save as PDF** prints the logo cleanly on A4.

## Rollback

- **Before push:** `git switch feat/T3C-S84-Remove-Total-Home-Care && git branch -D feat/T3C-B82-F83-Company-Icon`, then `pnpm exec supabase db reset --yes && pnpm db:types`. To clear the three seeded objects from local Storage while the stack is running, remove them in Studio (`http://127.0.0.1:54323 -> Storage -> invoice-assets`) or restart with `pnpm db:stop && pnpm db:start`.
- **After merge:** `git revert` the commits in reverse order. No database migration was added, so reverting re-deploys `render-invoice` and restores the templates and `config.jsonc` cleanly without any remote schema rollback.

## Conventional commits

Branch: `feat/T3C-B82-F83-Company-Icon`, branched after `T3C-S84` lands (`feat/T3C-S84-Remove-Total-Home-Care` or `main`). PR title: `feat(functions): render company logos in invoice templates`

1. `chore(db): seed company logos and font in invoice-assets bucket`
   - Stage: `supabase/config.jsonc`, `.github/workflows/ci.yml`, `supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/Figtree-Variable.woff2`, `supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000001/logo.png`, `supabase/seeds/invoice_assets/b0000000-0000-0000-0000-000000000003/logo.png`
   - Footer: `Refs: T3C-B82`
2. `feat(functions): check company logo in storage and map local asset url`
   - Stage: `supabase/functions/render-invoice/view.ts`, `supabase/functions/render-invoice/view.test.ts`, `supabase/functions/render-invoice/index.ts`, `supabase/functions/render-invoice/index.test.ts`, `supabase/functions/render-invoice/templates.test.ts` (Step 2 `hasLogo: true` fixture update)
   - Footer: `Refs: T3C-B82`
3. `feat(db): show company logos in invoice templates when present`
   - Stage: `supabase/seeds/invoice_templates/tidy-team-classic.html`, `supabase/seeds/invoice_templates/tidy-team-modern.html`, `supabase/seeds/invoice_templates/tidy-team-two-tone.html`, `supabase/seeds/invoice_templates/tidy-team-bold-header.html`, `supabase/seeds/invoice_templates/maids-in-pink.html`, `supabase/seeds/invoice_templates/diamond-mip.html`, `supabase/seeds/24_invoice_template_styles.sql`, `supabase/seeds/21_invoice_templates.sql`, `supabase/functions/render-invoice/templates.test.ts`, `supabase/tests/database/invoice_templates_seed.test.sql`
   - Footer: `Refs: T3C-F83`
4. `docs(db): document seeded invoice logos and has_logo placeholder`
   - Stage: `docs/architecture/0018-Invoice-Templates.md`, `docs/architecture/0006-Local-Seed-Data.md`, `docs/architecture/0022-Invoices.md`, `AGENTS.md`
   - Footer: `Refs: T3C-B82, T3C-F83`
5. `docs(plans): add T3C-B82 F83 company icon plan`
   - Stage: `.claude/plans/T3C-B82-F83-Company-Icon.md`
   - Footer: `Refs: T3C-B82, T3C-F83`

Each agent commit ends with the `Co-Authored-By` line after the footer.
