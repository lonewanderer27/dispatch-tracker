# T3C-NNN WordPress embed: Dispatch Tracker side (database, edge function, SPA)

> **Status: Draft, not approved.**
>
> **For the implementer:** this is the child plan for the `dispatch-tracker` repo. The design, the security model and the contract (token, messages, status codes, configuration names) are in the master plan `.claude/plans/T3C-NNN-WordPress-Embed-Master.md`; read it first and do not change the contract here. Follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Phases.** Phase 1 (Steps 0 to 2) is the database. Phase 2 (Step 3) is the `wp-sso` edge function. Phase 3 (Steps 4 to 8) is the sign-in part of the web app. Phase 4 (Steps 9 to 13) is user management on the Users page (create a user, unlink a WordPress account). Phase 5 (Steps 14 to 16) is e2e, CI and docs. Commits are listed in "Conventional commits".

## Why

Show a Dispatch Tracker page inside the WordPress admin, signed in through WordPress, with no other way in (master plan, "Why" and "What this does and does not protect"). This repo provides: the identity link and one-time-token table, the `wp-sso` edge function that turns a WordPress-signed token into a normal Supabase session, and an SPA mode that signs in only through the WordPress parent window. It also adds, to the Users page (Super Admin only), a way to create a user, to unlink a user's WordPress account and to delete a user (which also clears a sign-up that squats on someone's email).

## Facts (verified 2026-11-27)

Branch at the time of writing: `main`; the working tree is clean. The PR base in the git context is `feat/supabase-refine-starter`; see "Conventional commits".

1. **Migrations** present: `0001` to `0012`, `0018` to `0029`, `0031`, `0032`, `0036_cleaning_job_status_filter.sql`. **This plan uses `0037`.** If `supabase/migrations/0037_*` exists, **stop and report**.
2. **`rbac.test.sql`** (`supabase/tests/database/rbac.test.sql`) checks that **every table in schema `public`** has an `app_permissions` row for every role. The new tables are therefore created in a **private schema `sso`** (not exposed by the API: `supabase/config.jsonc:15` `"schemas": ["public", "graphql_public"]`), so that test and `plan(...)` counts are untouched. The one function the edge function needs is in `public` because the REST API only exposes `public`.
3. **Roles and profiles:** `profiles` rows are created by a trigger on `auth.users` insert (`0001_init.sql:40`). Fixed role ids: Admin `30000000-0000-0000-0000-000000000001`, User `...0002`, Super Admin `...0003`. The seeded local users are `admin@example.com`, `user@example.com`, `superadmin@example.com` (`supabase/seeds/01_users.sql`).
4. **Edge function conventions** (`supabase/functions/exchange-rate/index.ts`, `index.test.ts`): plain `fetch`, `export async function handler(req)`, `if (import.meta.main) { Deno.serve(...) }`, tests in Deno with `jsr:@std/assert@1` and a stubbed `globalThis.fetch`, `sanitizeOps: false, sanitizeResources: false`. `supabase/config.jsonc:463-467` has `"functions": { "exchange-rate": { "enabled": true, "verify_jwt": true } }`. `eslint.config.js` ignores `supabase/functions/**/*.ts`. `pnpm test:fn` is `deno test --allow-env --allow-net supabase/functions/`.
5. **Web app.** `src/shared/supabase.ts:16` is `export const supabase: AppSupabaseClient = createClient<Database>(url, anonKey)`. `src/vite-env.d.ts` declares `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `src/app/App.tsx` renders `<Routes>` (line 37) to `</Routes>` (line 64), and `<ThemedLayout Title={ThemedTitle}>` at line 41. `ThemedLayout` accepts `Header` and `Sider` props (the `@refinedev/ui-types` layout props); Step 7's typecheck gate confirms this. `src/app/` holds `App.tsx`, `features.ts` and `providers/`.
6. **Layering (ESLint-enforced, [0008](../../docs/architecture/0008-Feature-Folders.md)):** `app → features → shared → types`; `src/shared/` never imports `src/app/`. The new SPA code is app-level (it is used only by `App.tsx`), so it goes in `src/app/`; the mode constants it shares with `src/shared/supabase.ts` go in `src/shared/embed.ts`.
7. **Playwright** (`playwright.config.ts`): one `webServer` (`pnpm dev` on 5173), projects `setup` and `chromium` (both use `e2e/.auth/user.json` after login). CI (`.github/workflows/ci.yml:68`) writes `supabase/functions/.env` with one line `printf 'EXCHANGE_API_URL=http://exchange-stub:4010\n' > supabase/functions/.env` and then runs `supabase functions serve --env-file supabase/functions/.env`. `.env.local` (git-ignored) holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; CI writes it too.
8. **supabase-js 2.119.2.** `createClient` accepts `{ auth: { persistSession, detectSessionInUrl } }`; `FunctionsHttpError` is exported from `@supabase/supabase-js` and carries the `Response` in `.context`. GoTrue `POST /auth/v1/admin/generate_link` with `{ type: 'magiclink', email }` returns JSON with a top-level `hashed_token` and **does not send an email**.
9. **Prettier and ESLint** are the formatters; format only touched files.
10. Last architecture doc is `0008-Feature-Folders.md`; the next number is **0009**.
11. **Users feature** (`src/features/users/`): `api.ts` (`updateUserProfile` calls `admin_update_profile`, which raises `42501` unless `is_super_admin()`), `api.test.ts`, `roles.ts` (`USER_ROLE_ID`, `SUPER_ADMIN_ROLE_ID`), `routes.tsx` (resource `profiles`, list `/users`, edit `/users/edit/:id`, no create route), `pages/UserList.tsx` (a Refine `useTable` on `profiles` with `<List canCreate={false}>`, columns Display name, Role, Created, Actions) and `pages/UserEdit.tsx`. There is no `hooks.ts` yet. `profiles` has no email column; the email is only in `auth.users`.
12. **Access control** (`src/app/providers/accessControlProvider.ts:7`): `SUPER_ADMIN_ONLY = new Set(['profiles'])` denies **every action** on `profiles` to non-Super Admins, so the new `/users/create` route is covered with no change there. It only shapes the UI; the database enforces the rule.
13. `admin_update_profile` and `is_super_admin` are in `supabase/migrations/0005_user_admin.sql` (security definer, `search_path = ''`, `revoke ... from public, anon`, `grant execute ... to authenticated`). The new functions copy that style. `user_admin.test.sql` impersonates users with `set local role authenticated` plus `set_config('request.jwt.claims', ...)`.
14. `e2e/users.spec.ts` signs in as `superadmin@example.com` through `/login` on the main dev server (port 5173).

## Decisions already made (do not reopen)

All decisions of the master plan apply. In addition:

- Database objects: schema `sso`, tables `sso.wp_identities` and `sso.used_tokens`, function `public.sso_link_identity(...)`. Names are fixed because the edge function and the tests use them.
- The edge function is called `wp-sso`, with `verify_jwt = false` (the caller has no Supabase session yet; its own HMAC check is the authentication). It talks to Supabase with plain `fetch` and the service role key (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` are provided to every function by the platform).
- `verifyOtp` type is `'magiclink'`.
- The SPA decides **at runtime**, not at build time: it is *embedded* when `VITE_WP_ORIGIN` is set **and** the page runs inside an iframe (`window.parent !== window`); otherwise it is *standalone* and behaves exactly as before (login page, saved session, full layout, sign-up). One build serves both, so the standalone address keeps working. Re-check interval 15 minutes, reply timeout 10 seconds.
- When embedded, only `persistSession: false` and `detectSessionInUrl: false` are changed on the client; token refresh stays automatic. Embedded sign-out uses `signOut({ scope: 'local' })`, so it never ends the same person's standalone sessions.
- **Create user** is an edge function (`admin-create-user`), not SQL, because creating an auth user needs the service role. It is Super Admin only: `verify_jwt = true`, and the function asks the database `is_super_admin()` **as the caller** before it touches the service role. The user is created **confirmed, and no email is sent**. The form has an **optional initial password** (8 to 72 characters): when given, the user can sign in with email and password, which is how the app is used **before** the WordPress launch; when empty, the user has no password and can sign in only through WordPress; display name and role are then set through `admin_update_profile` as the caller. If that step fails the new user is deleted again.
- **Unlink** is the security definer function `admin_unlink_wp_identity(uuid)` (Super Admin only). It deletes the link **and the user's sessions** (so they are signed out everywhere). Unlinking is also how a replaced WordPress account is fixed: the next WordPress login links again by email. A Super Admin may unlink themselves (the confirmation says they will be signed out).
- **The Users list** gets Email and WordPress (Linked or Not linked) columns, from one function `admin_list_user_links()` (Super Admin only, also the first place the app shows emails). The list is not paged (the API returns at most 1000 rows, far above the expected number of users).
- **Delete user** is the security definer function `admin_delete_user(uuid)` (Super Admin only). It deletes the row in `auth.users`; `profiles`, `todos`, the WordPress link and the user's sessions go with it through the existing `on delete cascade` foreign keys (the only tables that reference a user are `profiles` and `todos`, `0001_init.sql:7,61`, and `sso.wp_identities` from `0037`). A Super Admin **cannot delete themselves**, so at least one Super Admin always exists. It is how a stranger's unconfirmed sign-up that squats on an employee's email is cleared without the Supabase dashboard; it works on any user, so the confirmation dialog says what is lost. Banning a user and editing an email are **not** part of this plan.
- This **is** a major architectural change (authentication), so Step 15 documents it in `docs/architecture/0009-WordPress-Embed.md`.
- Browser test uses a fake WordPress origin `http://wp.test` served by Playwright route interception, and a second Vite dev server on port `5174` with `VITE_WP_ORIGIN` set (the main server on 5173 has none, so it is standalone).

### Open question (does not block)

- If `type: 'magiclink'` is rejected by `verifyOtp` on the installed GoTrue (Step 14 e2e fails with an auth error), the fix is to use `type: 'email'`. That is a one-word change in `wordpressSso.ts`; **stop and report** rather than trying it.

## Out of scope

- The WordPress plugin "Dispatch Tracker", the primary integrator on the WordPress side (separate plan, other repo).
- Banning users, editing a user's email, hosting, DNS, response headers for the hosted SPA (master plan, "Production checklist").
- Any change to standalone behaviour, the `/login` and `/register` pages, `authProvider.ts`, RLS or `app_permissions`.
- Unit-testing the iframe handshake inside `WordPressGate` (the e2e test covers it).

## Steps

### Step 0: baseline

```bash
git status --short
ls supabase/migrations | tail -3
pnpm test
```

**Expect:** no output from `git status --short`; the `ls` shows `0036_cleaning_job_status_filter.sql` as the last line and no `0037`; `pnpm test` passes (all files green). Otherwise stop and report.

Create the branch: `git switch -c feat/T3C-NNN-WordPress-Embed` (replace `NNN` with the real ticket number if one exists by now).

### Phase 1: database

#### Step 1: migration

Create `supabase/migrations/0037_wp_sso.sql` with exactly:

```sql
-- 0037_wp_sso: single sign-on from the WordPress admin.
-- The edge function wp-sso (service role) calls public.sso_link_identity() once per login.
-- Nothing here is reachable by anon or authenticated users.

create schema sso;
revoke all on schema sso from public, anon, authenticated;

-- Which WordPress user is which Dispatch user. Bound the first time, by email; after that the
-- (wp_site, wp_user_id) pair is the identity and the email in later tokens is ignored.
create table sso.wp_identities (
  wp_site    text   not null check (char_length(wp_site) > 0),
  wp_user_id bigint not null check (wp_user_id > 0),
  user_id    uuid   not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wp_site, wp_user_id),
  constraint wp_identities_user_id_key unique (user_id)
);

-- Token ids already used. A repeated jti is a replay.
create table sso.used_tokens (
  jti        text primary key check (char_length(jti) > 0),
  expires_at timestamptz not null
);

alter table sso.wp_identities enable row level security;
alter table sso.used_tokens   enable row level security;
revoke all on sso.wp_identities from public, anon, authenticated;
revoke all on sso.used_tokens   from public, anon, authenticated;
-- No policies: only the owner (the security definer function below) reads or writes.

-- Errors the edge function maps to HTTP codes:
--   23505 unique_violation: replayed jti, or the Dispatch user is linked to another WordPress user
--   P0002 no_data_found:    no active user with a confirmed email has this email
create function public.sso_link_identity(
  p_wp_site    text,
  p_wp_user_id bigint,
  p_email      text,
  p_jti        text,
  p_expires_at timestamptz
)
returns table (linked_user_id uuid, linked_email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  delete from sso.used_tokens where expires_at < now();
  insert into sso.used_tokens (jti, expires_at) values (p_jti, p_expires_at);

  select i.user_id into v_user_id
  from sso.wp_identities i
  where i.wp_site = p_wp_site and i.wp_user_id = p_wp_user_id;

  if v_user_id is null then
    select u.id into v_user_id
    from auth.users u
    where lower(u.email) = lower(p_email)
      and u.email_confirmed_at is not null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now());
    if v_user_id is null then
      raise exception 'no Dispatch user has this email' using errcode = 'P0002';
    end if;
    insert into sso.wp_identities (wp_site, wp_user_id, user_id)
    values (p_wp_site, p_wp_user_id, v_user_id);
  end if;

  return query
  select u.id, u.email::text
  from auth.users u
  where u.id = v_user_id
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now());
end;
$$;

revoke all on function public.sso_link_identity(text, bigint, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.sso_link_identity(text, bigint, text, text, timestamptz)
  to service_role;
```

**Gate:** `pnpm db:reset`
**Expect:** it applies every migration including `0037_wp_sso.sql` with no error, loads the seeds, and ends after regenerating types. Then `git diff --stat src/types/database.types.ts` shows the file changed, and `grep -n sso_link_identity src/types/database.types.ts` prints a match (the generated `Functions` entry). Never hand-edit that file.

#### Step 2: pgTAP test

Create `supabase/tests/database/sso.test.sql` with exactly:

```sql
-- pgTAP: WordPress single sign-on (0037). The sso schema is private; sso_link_identity is service-role only.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token, email_confirmed_at)
values
  ('a5500000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sso-a@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now()),
  ('b5500000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sso-b@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now()),
  ('c5500000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sso-c@test.local', '', '{}', '{}', now(), now(), '', '', '', '', null);

-- 1-2: RLS is on for both tables.
select ok(
  (select relrowsecurity from pg_class where oid = 'sso.wp_identities'::regclass),
  'sso.wp_identities has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'sso.used_tokens'::regclass),
  'sso.used_tokens has RLS enabled'
);

-- 3: signed-in users cannot read the link table.
set local role authenticated;
select throws_ok(
  'select count(*) from sso.wp_identities',
  '42501',
  null,
  'authenticated is denied on the sso schema'
);
reset role;

-- 4-5: only the service role can run the function.
set local role anon;
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 1, 'x@y.z', 'jti-0', now())$$,
  '42501',
  null,
  'anon cannot run sso_link_identity'
);
reset role;
set local role authenticated;
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 1, 'x@y.z', 'jti-0', now())$$,
  '42501',
  null,
  'authenticated cannot run sso_link_identity'
);
reset role;

-- 6-7: the first login binds the WordPress user to the Dispatch user with the same email (any case).
set local role service_role;
select is(
  (select linked_user_id from public.sso_link_identity(
    'https://wp.test', 7, 'SSO-A@Test.Local', 'jti-1', now() + interval '2 minutes')),
  'a5500000-0000-0000-0000-00000000000a'::uuid,
  'first login links by email, ignoring case'
);
reset role;
select is(
  (select count(*) from sso.wp_identities where wp_site = 'https://wp.test' and wp_user_id = 7),
  1::bigint,
  'the link is stored'
);

-- 8: later logins use the link, not the email.
set local role service_role;
select is(
  (select linked_user_id from public.sso_link_identity(
    'https://wp.test', 7, 'changed@elsewhere.test', 'jti-2', now() + interval '2 minutes')),
  'a5500000-0000-0000-0000-00000000000a'::uuid,
  'a later login ignores the email in the token'
);

-- 9: replay.
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 7, 'sso-a@test.local', 'jti-2', now() + interval '2 minutes')$$,
  '23505',
  null,
  'a replayed jti is rejected'
);

-- 10: no matching user.
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 8, 'nobody@test.local', 'jti-3', now() + interval '2 minutes')$$,
  'P0002',
  null,
  'an unknown email is rejected'
);

-- 11: a second WordPress user cannot claim an already linked Dispatch user.
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 9, 'sso-a@test.local', 'jti-4', now() + interval '2 minutes')$$,
  '23505',
  null,
  'a Dispatch user linked to one WordPress user cannot be claimed by another'
);
reset role;

-- 12-13: expired token ids are purged on the next login.
insert into sso.used_tokens (jti, expires_at) values ('old-jti', now() - interval '1 day');
set local role service_role;
select lives_ok(
  $$select * from public.sso_link_identity('https://wp.test', 7, 'sso-a@test.local', 'jti-5', now() + interval '2 minutes')$$,
  'another login still works'
);
reset role;
select is(
  (select count(*) from sso.used_tokens where jti = 'old-jti'),
  0::bigint,
  'expired token ids are deleted'
);

-- 14: an unconfirmed email (for example someone who signed up with another person's address) cannot be linked.
set local role service_role;
select throws_ok(
  $$select * from public.sso_link_identity('https://wp.test', 10, 'sso-c@test.local', 'jti-6', now() + interval '2 minutes')$$,
  'P0002',
  null,
  'a user whose email is not confirmed cannot be linked'
);
reset role;

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** every file passes, including `sso.test.sql` (14 tests, all `ok`). If `rbac.test.sql` fails, **stop and report** (it must not, because the tables are not in `public`).

### Phase 2: edge function

#### Step 3: `wp-sso`

3a. Edit `supabase/config.jsonc`. Find:

```
    "exchange-rate": {
      "enabled": true,
      "verify_jwt": true
    }
```

Replace with:

```
    "exchange-rate": {
      "enabled": true,
      "verify_jwt": true
    },
    "wp-sso": {
      "enabled": true,
      "verify_jwt": false
    }
```

3b. Create `supabase/functions/wp-sso/index.ts` with exactly:

```ts
// wp-sso edge function: turns a token signed by the Dispatch Tracker WordPress plugin into a Supabase login token.
// - verify_jwt = false in config.jsonc: the caller has no session yet. The HMAC check below is the authentication.
// - POST { token }. Contract: .claude/plans/T3C-NNN-WordPress-Embed-Master.md ("Contract").
// - Needs WP_SSO_SECRET (32+ chars), WP_SSO_ISSUER and WP_SSO_APP_ORIGIN (CORS). SUPABASE_URL and
//   SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
// - Returns { token_hash }; the browser then calls supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }).

const AUDIENCE = 'dispatch-tracker'
const MAX_TOKEN_LENGTH = 2048
const MAX_LIFETIME_S = 120
const SKEW_S = 30
const MIN_SECRET_LENGTH = 32

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export interface Claims {
  iss: string
  sub: number
  email: string
  exp: number
  jti: string
}

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': Deno.env.get('WP_SSO_APP_ORIGIN') ?? '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  })
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  try {
    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
  } catch {
    return null
  }
}

function parseObject(bytes: Uint8Array | null): Record<string, unknown> | null {
  if (!bytes) return null
  try {
    const value: unknown = JSON.parse(decoder.decode(bytes))
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

// Returns the claims when the token is authentic and fresh, otherwise null.
export async function verifyToken(
  token: string,
  secret: string,
  issuer: string,
  nowSeconds: number,
): Promise<Claims | null> {
  if (token.length > MAX_TOKEN_LENGTH) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]

  const header = parseObject(fromBase64Url(headerPart))
  if (header?.alg !== 'HS256') return null

  const signature = fromBase64Url(signaturePart)
  if (!signature || signature.length === 0) return null
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const authentic = await crypto.subtle.verify(
    'HMAC',
    key,
    signature,
    encoder.encode(`${headerPart}.${payloadPart}`),
  )
  if (!authentic) return null

  const p = parseObject(fromBase64Url(payloadPart))
  if (!p) return null
  const { iss, aud, sub, email, iat, exp, jti } = p
  if (iss !== issuer || aud !== AUDIENCE) return null
  if (typeof sub !== 'string' || !/^[1-9][0-9]{0,14}$/.test(sub)) return null
  if (typeof email !== 'string' || email.length > 254 || !email.includes('@')) return null
  if (typeof jti !== 'string' || !/^[0-9a-f]{32}$/.test(jti)) return null
  if (typeof iat !== 'number' || typeof exp !== 'number') return null
  if (!Number.isInteger(iat) || !Number.isInteger(exp)) return null
  if (exp <= iat || exp - iat > MAX_LIFETIME_S) return null
  if (iat > nowSeconds + SKEW_S) return null
  if (exp + SKEW_S < nowSeconds) return null

  return { iss, sub: Number(sub), email, exp, jti }
}

export async function handler(req: Request, now: () => number = Date.now): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method not allowed' })
  }

  const secret = Deno.env.get('WP_SSO_SECRET') ?? ''
  const issuer = Deno.env.get('WP_SSO_ISSUER') ?? ''
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (secret.length < MIN_SECRET_LENGTH || issuer === '' || supabaseUrl === '' || serviceKey === '') {
    return json(500, { error: 'not configured' })
  }

  const body: unknown = await req.json().catch(() => null)
  const token =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>).token : undefined
  if (typeof token !== 'string') {
    return json(401, { error: 'invalid_token' })
  }

  const claims = await verifyToken(token, secret, issuer, Math.floor(now() / 1000))
  if (!claims) {
    return json(401, { error: 'invalid_token' })
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  let linkRes: Response
  try {
    linkRes = await fetch(`${supabaseUrl}/rest/v1/rpc/sso_link_identity`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        p_wp_site: claims.iss,
        p_wp_user_id: claims.sub,
        p_email: claims.email,
        p_jti: claims.jti,
        p_expires_at: new Date((claims.exp + SKEW_S) * 1000).toISOString(),
      }),
    })
  } catch {
    return json(502, { error: 'upstream network error' })
  }
  if (!linkRes.ok) {
    const failure = (await linkRes.json().catch(() => null)) as { code?: unknown } | null
    if (failure?.code === 'P0002') return json(403, { error: 'no_matching_user' })
    if (failure?.code === '23505') return json(403, { error: 'rejected' })
    return json(502, { error: 'upstream error' })
  }
  const rows = (await linkRes.json().catch(() => null)) as { linked_email?: unknown }[] | null
  const email = rows?.[0]?.linked_email
  if (typeof email !== 'string') {
    return json(403, { error: 'rejected' })
  }

  let generateRes: Response
  try {
    generateRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ type: 'magiclink', email }),
    })
  } catch {
    return json(502, { error: 'upstream network error' })
  }
  const generated = (await generateRes.json().catch(() => null)) as { hashed_token?: unknown } | null
  if (!generateRes.ok || typeof generated?.hashed_token !== 'string') {
    return json(502, { error: 'upstream error' })
  }
  return json(200, { token_hash: generated.hashed_token })
}

if (import.meta.main) {
  Deno.serve((req) => handler(req))
}
```

3c. Create `supabase/functions/wp-sso/index.test.ts` with exactly:

```ts
// Run with: deno test --allow-env --allow-net supabase/functions/wp-sso/index.test.ts
// No network: globalThis.fetch is stubbed. The clock is fixed to just after the shared test vector's iat.
import { assertEquals } from 'jsr:@std/assert@1'
import { handler, verifyToken } from './index.ts'

// Shared test vector, identical to the master plan and the Dispatch Tracker plugin test.
const SECRET = 'test-secret-test-secret-test-secret-0000'
const VECTOR =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL3dwLnRlc3QiLCJhdWQiOiJkaXNwYXRjaC10cmFja2VyIiwic3ViIjoiNyIsImVtYWlsIjoiYUBiLmNvIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDAwNjAsImp0aSI6IjAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAxIn0.Ya37YnH3UQyAVLe3NdLilggKSrBqGmOm025Xcb6Dcqk'
const NOW_MS = 1_700_000_030_000

const realFetch = globalThis.fetch

function setEnv(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    WP_SSO_SECRET: SECRET,
    WP_SSO_ISSUER: 'https://wp.test',
    WP_SSO_APP_ORIGIN: 'https://app.test',
    SUPABASE_URL: 'http://supabase.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) Deno.env.set(key, value)
}

interface Call {
  url: string
  body: unknown
}

function stubFetch(impl: (url: string) => Response) {
  const calls: Call[] = []
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    calls.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
    return Promise.resolve(impl(url))
  }
  return calls
}

function okUpstream(url: string): Response {
  if (url.endsWith('/rest/v1/rpc/sso_link_identity')) {
    return new Response(JSON.stringify([{ linked_user_id: 'u1', linked_email: 'a@b.co' }]), { status: 200 })
  }
  return new Response(JSON.stringify({ hashed_token: 'hash-123' }), { status: 200 })
}

function post(token: unknown): Request {
  return new Request('http://localhost/wp-sso', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }),
  })
}

function b64url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const opts = { sanitizeOps: false, sanitizeResources: false }

Deno.test({
  name: 'verifyToken accepts the shared test vector',
  ...opts,
  fn: async () => {
    const claims = await verifyToken(VECTOR, SECRET, 'https://wp.test', 1_700_000_030)
    assertEquals(claims, {
      iss: 'https://wp.test',
      sub: 7,
      email: 'a@b.co',
      exp: 1_700_000_060,
      jti: '00000000000000000000000000000001',
    })
  },
})

Deno.test({
  name: 'valid token returns a token_hash and calls the database with the claims',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(okUpstream)
    try {
      const res = await handler(post(VECTOR), () => NOW_MS)
      assertEquals(res.status, 200)
      assertEquals(await res.json(), { token_hash: 'hash-123' })
      assertEquals(calls.length, 2)
      assertEquals(calls[0]?.url, 'http://supabase.test/rest/v1/rpc/sso_link_identity')
      assertEquals(calls[0]?.body, {
        p_wp_site: 'https://wp.test',
        p_wp_user_id: 7,
        p_email: 'a@b.co',
        p_jti: '00000000000000000000000000000001',
        p_expires_at: new Date(1_700_000_090_000).toISOString(),
      })
      assertEquals(calls[1]?.url, 'http://supabase.test/auth/v1/admin/generate_link')
      assertEquals(calls[1]?.body, { type: 'magiclink', email: 'a@b.co' })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'a changed signature is rejected and nothing is called',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(okUpstream)
    try {
      const tampered = VECTOR.slice(0, -2) + (VECTOR.endsWith('qk') ? 'qm' : 'qk')
      const res = await handler(post(tampered), () => NOW_MS)
      assertEquals(res.status, 401)
      assertEquals(await res.json(), { error: 'invalid_token' })
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'alg none is rejected',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(okUpstream)
    try {
      const payload = VECTOR.split('.')[1] ?? ''
      const token = `${b64url('{"alg":"none","typ":"JWT"}')}.${payload}.`
      const res = await handler(post(token), () => NOW_MS)
      assertEquals(res.status, 401)
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'an expired token is rejected',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(okUpstream)
    try {
      const res = await handler(post(VECTOR), () => NOW_MS + 5 * 60 * 1000)
      assertEquals(res.status, 401)
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'a token from another issuer is rejected',
  ...opts,
  fn: async () => {
    setEnv({ WP_SSO_ISSUER: 'https://other.test' })
    const calls = stubFetch(okUpstream)
    try {
      const res = await handler(post(VECTOR), () => NOW_MS)
      assertEquals(res.status, 401)
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'a body without a token is rejected',
  ...opts,
  fn: async () => {
    setEnv()
    const res = await handler(post(undefined), () => NOW_MS)
    assertEquals(res.status, 401)
  },
})

Deno.test({
  name: 'an unknown email maps to 403 no_matching_user',
  ...opts,
  fn: async () => {
    setEnv()
    stubFetch(() => new Response(JSON.stringify({ code: 'P0002', message: 'x' }), { status: 400 }))
    try {
      const res = await handler(post(VECTOR), () => NOW_MS)
      assertEquals(res.status, 403)
      assertEquals(await res.json(), { error: 'no_matching_user' })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'a replay or a link conflict maps to 403 rejected',
  ...opts,
  fn: async () => {
    setEnv()
    stubFetch(() => new Response(JSON.stringify({ code: '23505', message: 'x' }), { status: 409 }))
    try {
      const res = await handler(post(VECTOR), () => NOW_MS)
      assertEquals(res.status, 403)
      assertEquals(await res.json(), { error: 'rejected' })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'GET is 405, a short secret is 500, OPTIONS is 204 with the app origin',
  ...opts,
  fn: async () => {
    setEnv()
    const get = await handler(new Request('http://localhost/wp-sso'), () => NOW_MS)
    assertEquals(get.status, 405)

    const options = await handler(new Request('http://localhost/wp-sso', { method: 'OPTIONS' }))
    assertEquals(options.status, 204)
    assertEquals(options.headers.get('Access-Control-Allow-Origin'), 'https://app.test')

    setEnv({ WP_SSO_SECRET: 'too-short' })
    const unconfigured = await handler(post(VECTOR), () => NOW_MS)
    assertEquals(unconfigured.status, 500)
  },
})
```

3d. Edit `supabase/functions/.env.example`: append at the end of the file these lines (keep the existing lines):

```
# WordPress single sign-on (function wp-sso). See docs/architecture/0009-WordPress-Embed.md.
# WP_SSO_SECRET must be 32+ characters and equal DISPATCH_SSO_SECRET in WordPress.
# For the e2e tests use the values in e2e/constants.ts.
# WP_SSO_SECRET=e2e-secret-e2e-secret-e2e-secret-0000
# WP_SSO_ISSUER=http://wp.test
# WP_SSO_APP_ORIGIN=http://127.0.0.1:5174
```

**Gate:** `pnpm test:fn`
**Expect:** the existing `exchange-rate` tests and the 10 new `wp-sso` tests all pass; no network is used. `git status --short deno.lock` prints nothing (no new imports). If `deno.lock` changed, stop and report.

### Phase 3: web app

#### Step 4: mode constants and client options

4a. Edit `src/vite-env.d.ts`. Find:

```
  readonly VITE_SUPABASE_ANON_KEY: string
```

Replace with:

```
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_WP_ORIGIN?: string
```

4b. Create `src/shared/embed.ts` with exactly:

```ts
// Whether the app runs embedded in the WordPress admin. Decided at run time, so one build serves both.
// See docs/architecture/0009-WordPress-Embed.md.
//   embedded:   VITE_WP_ORIGIN is set and the page is inside an iframe. It signs in only through the
//               WordPress parent window and hides its own header and sidebar.
//   standalone: anything else. Exactly the app as it was: login page, saved session, full layout.

// The one origin allowed to embed the app and to send it a sign-in token, such as https://example.com.
// Empty (not set) turns embedding off.
export const wpOrigin: string = import.meta.env.VITE_WP_ORIGIN ?? ''

if (wpOrigin !== '' && !/^https?:\/\/[^/\s]+$/.test(wpOrigin)) {
  throw new Error(
    'VITE_WP_ORIGIN must be an origin such as https://example.com (no path, no trailing slash), or not set.',
  )
}

export const isEmbedded: boolean = wpOrigin !== '' && window.parent !== window
```

4c. Edit `src/shared/supabase.ts`. Find:

```
export const supabase: AppSupabaseClient = createClient<Database>(url, anonKey)
```

Replace with:

```
// Embedded in WordPress the session lives in memory only: a reload runs the WordPress handshake again.
export const supabase: AppSupabaseClient = createClient<Database>(
  url,
  anonKey,
  isEmbedded
    ? { auth: { persistSession: false, detectSessionInUrl: false } }
    : undefined,
)
```

and add this import line right after the existing line `import type { Database } from '@/types/database.types'`:

```
import { isEmbedded } from '@/shared/embed'
```

**Gate:** `pnpm typecheck`
**Expect:** no errors.

#### Step 5: handshake logic and its tests

Create `src/app/providers/wordpressSso.ts` with exactly:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
import type { AppSupabaseClient } from '@/shared/supabase'

// Messages between this app (in an iframe) and the WordPress admin page that embeds it.
// Contract: .claude/plans/T3C-NNN-WordPress-Embed-Master.md.
export const SSO_SOURCE = 'dispatch-sso'
export const RECHECK_MS = 15 * 60 * 1000
export const REPLY_TIMEOUT_MS = 10_000
const MAX_TOKEN_LENGTH = 2048

export type SsoReply = { type: 'token'; token: string } | { type: 'denied' }

export type ExchangeResult =
  | { ok: true }
  | { ok: false; reason: 'no_matching_user' | 'rejected' | 'invalid_token' | 'unavailable' }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// Accepts a message only from the WordPress origin AND from the parent window. Anything else is null.
export function parseSsoMessage(
  event: { origin: string; source: unknown; data: unknown },
  wpOrigin: string,
  parent: unknown,
): SsoReply | null {
  if (event.origin !== wpOrigin || event.source !== parent) return null
  const data = event.data
  if (!isRecord(data) || data.source !== SSO_SOURCE) return null
  if (data.type === 'denied') return { type: 'denied' }
  if (
    data.type === 'token' &&
    typeof data.token === 'string' &&
    data.token.length > 0 &&
    data.token.length <= MAX_TOKEN_LENGTH
  ) {
    return { type: 'token', token: data.token }
  }
  return null
}

// Asks the WordPress page for a fresh token. The browser delivers it only if the parent is wpOrigin.
export function requestToken(win: Window, wpOrigin: string): void {
  win.parent.postMessage({ source: SSO_SOURCE, type: 'request-token' }, wpOrigin)
}

// Trades the WordPress token for a Supabase session (kept in memory in wordpress mode).
export async function exchangeToken(client: AppSupabaseClient, token: string): Promise<ExchangeResult> {
  const { data, error } = await client.functions.invoke<{ token_hash?: string }>('wp-sso', {
    body: { token },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body: unknown = await (error.context as Response).json().catch(() => null)
      const code = isRecord(body) ? body.error : undefined
      if (code === 'no_matching_user' || code === 'rejected' || code === 'invalid_token') {
        return { ok: false, reason: code }
      }
    }
    return { ok: false, reason: 'unavailable' }
  }
  if (!data?.token_hash) return { ok: false, reason: 'unavailable' }

  const { error: otpError } = await client.auth.verifyOtp({
    token_hash: data.token_hash,
    type: 'magiclink',
  })
  return otpError ? { ok: false, reason: 'unavailable' } : { ok: true }
}
```

Create `src/app/providers/wordpressSso.test.ts` with exactly:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { exchangeToken, parseSsoMessage, requestToken } from '@/app/providers/wordpressSso'
import type { AppSupabaseClient } from '@/shared/supabase'

const WP = 'https://wp.test'
const parent = { name: 'parent' }

describe('parseSsoMessage', () => {
  const token = { source: 'dispatch-sso', type: 'token', token: 'abc' }

  it('accepts a token from the WordPress origin and the parent window', () => {
    expect(parseSsoMessage({ origin: WP, source: parent, data: token }, WP, parent)).toEqual({
      type: 'token',
      token: 'abc',
    })
  })

  it('accepts denied', () => {
    const data = { source: 'dispatch-sso', type: 'denied' }
    expect(parseSsoMessage({ origin: WP, source: parent, data }, WP, parent)).toEqual({ type: 'denied' })
  })

  it('ignores another origin', () => {
    expect(parseSsoMessage({ origin: 'https://evil.test', source: parent, data: token }, WP, parent)).toBeNull()
  })

  it('ignores another window', () => {
    expect(parseSsoMessage({ origin: WP, source: {}, data: token }, WP, parent)).toBeNull()
  })

  it('ignores messages that are not ours or are malformed', () => {
    for (const data of [
      null,
      'text',
      { type: 'token', token: 'abc' },
      { source: 'dispatch-sso', type: 'token' },
      { source: 'dispatch-sso', type: 'token', token: '' },
      { source: 'dispatch-sso', type: 'token', token: 'x'.repeat(2049) },
      { source: 'dispatch-sso', type: 'other' },
    ]) {
      expect(parseSsoMessage({ origin: WP, source: parent, data }, WP, parent)).toBeNull()
    }
  })
})

describe('requestToken', () => {
  it('posts to the parent, addressed to the WordPress origin only', () => {
    const postMessage = vi.fn()
    requestToken({ parent: { postMessage } } as unknown as Window, WP)
    expect(postMessage).toHaveBeenCalledWith({ source: 'dispatch-sso', type: 'request-token' }, WP)
  })
})

function fakeClient(invoke: unknown, verifyOtp = vi.fn().mockResolvedValue({ error: null })) {
  return {
    client: { functions: { invoke }, auth: { verifyOtp } } as unknown as AppSupabaseClient,
    verifyOtp,
  }
}

describe('exchangeToken', () => {
  it('signs in with the returned token_hash', async () => {
    const { client, verifyOtp } = fakeClient(vi.fn().mockResolvedValue({ data: { token_hash: 'h1' }, error: null }))
    expect(await exchangeToken(client, 'jwt')).toEqual({ ok: true })
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'h1', type: 'magiclink' })
  })

  it('reports the reason the function gave', async () => {
    const response = new Response(JSON.stringify({ error: 'no_matching_user' }), { status: 403 })
    const { client, verifyOtp } = fakeClient(
      vi.fn().mockResolvedValue({ data: null, error: new FunctionsHttpError(response) }),
    )
    expect(await exchangeToken(client, 'jwt')).toEqual({ ok: false, reason: 'no_matching_user' })
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('reports unavailable for any other failure', async () => {
    const { client } = fakeClient(vi.fn().mockResolvedValue({ data: null, error: new Error('network') }))
    expect(await exchangeToken(client, 'jwt')).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('reports unavailable when verifyOtp fails', async () => {
    const { client } = fakeClient(
      vi.fn().mockResolvedValue({ data: { token_hash: 'h1' }, error: null }),
      vi.fn().mockResolvedValue({ error: new Error('bad') }),
    )
    expect(await exchangeToken(client, 'jwt')).toEqual({ ok: false, reason: 'unavailable' })
  })
})
```

**Gate:** `pnpm vitest run src/app/providers/wordpressSso.test.ts`
**Expect:** 10 tests pass.

#### Step 6: the gate component and its test

Create `src/app/WordPressGate.tsx` with exactly:

```tsx
import { Result, Spin } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import {
  RECHECK_MS,
  REPLY_TIMEOUT_MS,
  exchangeToken,
  parseSsoMessage,
  requestToken,
} from '@/app/providers/wordpressSso'
import { isEmbedded, wpOrigin } from '@/shared/embed'
import { supabase } from '@/shared/supabase'

type GateState = 'waiting' | 'ready' | 'denied' | 'no_matching_user' | 'unavailable'

function EmbeddedGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>('waiting')

  useEffect(() => {
    let timeout: number | undefined
    const ask = () => {
      requestToken(window, wpOrigin)
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        setState((current) => (current === 'ready' ? current : 'unavailable'))
      }, REPLY_TIMEOUT_MS)
    }
    const onMessage = (event: MessageEvent) => {
      const reply = parseSsoMessage(event, wpOrigin, window.parent)
      if (!reply) return
      window.clearTimeout(timeout)
      if (reply.type === 'denied') {
        // Local scope: ends only this embedded session, never the person's standalone sessions.
        void supabase.auth.signOut({ scope: 'local' }).finally(() => {
          setState('denied')
        })
        return
      }
      void exchangeToken(supabase, reply.token).then((result) => {
        if (result.ok) setState('ready')
        else setState(result.reason === 'no_matching_user' ? 'no_matching_user' : 'unavailable')
      })
    }
    window.addEventListener('message', onMessage)
    ask()
    const interval = window.setInterval(ask, RECHECK_MS)
    return () => {
      window.removeEventListener('message', onMessage)
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [])

  if (state === 'ready') return <>{children}</>
  if (state === 'waiting') {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <Spin size="large" />
      </div>
    )
  }
  if (state === 'denied') {
    return <Result status="warning" title="Your WordPress session has ended." subTitle="Reload this page." />
  }
  if (state === 'no_matching_user') {
    return (
      <Result
        status="403"
        title="No Dispatch Tracker account matches your WordPress email."
        subTitle="Ask an administrator to create one."
      />
    )
  }
  return (
    <Result
      status="error"
      title="Could not sign in to Dispatch Tracker."
      subTitle="Reload this page. If it keeps failing, tell an administrator."
    />
  )
}

// Standalone: the app as it always was. Embedded in the WordPress admin: it renders only after the handshake.
export function WordPressGate({ children }: { children: ReactNode }) {
  if (!isEmbedded) return <>{children}</>
  return <EmbeddedGate>{children}</EmbeddedGate>
}
```

Create `src/app/WordPressGate.test.tsx` with exactly:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const mode = vi.hoisted(() => ({ isEmbedded: false, wpOrigin: 'https://wp.test' }))
vi.mock('@/shared/embed', () => mode)
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

const { WordPressGate } = await import('@/app/WordPressGate')

describe('WordPressGate', () => {
  it('renders the app untouched when standalone', () => {
    mode.isEmbedded = false
    render(<WordPressGate>app content</WordPressGate>)
    expect(screen.getByText('app content')).toBeInTheDocument()
  })

  it('does not render the app until the WordPress handshake completes when embedded', () => {
    mode.isEmbedded = true
    render(<WordPressGate>app content</WordPressGate>)
    expect(screen.queryByText('app content')).not.toBeInTheDocument()
  })
})
```

**Gate:** `pnpm vitest run src/app/WordPressGate.test.tsx`
**Expect:** 2 tests pass.

#### Step 7: wire it into `App.tsx`

Edits to `src/app/App.tsx`:

1. Find `import { features } from '@/app/features'` and replace with:

```
import { features } from '@/app/features'
import { WordPressGate } from '@/app/WordPressGate'
import { isEmbedded } from '@/shared/embed'
```

2. Find `const resources = features.map((feature) => feature.resource)` and replace with:

```
const resources = features.map((feature) => feature.resource)

// Embedded, WordPress is the navigation: the app hides its own header and sidebar. Standalone is unchanged.
const HIDDEN = () => null
const embeddedLayout = isEmbedded ? { Header: HIDDEN, Sider: HIDDEN } : {}
```

3. Find `<ThemedLayout Title={ThemedTitle}>` and replace with `<ThemedLayout Title={ThemedTitle} {...embeddedLayout}>`.
4. Find `        <Routes>` (the opening tag at line 37) and replace with `        <WordPressGate>\n        <Routes>`. Find `        </Routes>` (line 64) and replace with `        </Routes>\n        </WordPressGate>`.

Then format the touched files: `pnpm exec prettier --write src/app/App.tsx src/app/WordPressGate.tsx src/app/WordPressGate.test.tsx src/app/providers/wordpressSso.ts src/app/providers/wordpressSso.test.ts src/shared/embed.ts src/shared/supabase.ts src/vite-env.d.ts`

**Gate:** `pnpm lint && pnpm typecheck && pnpm test`
**Expect:** no lint or type errors; all Vitest files pass (the 3 new test files included). If `ThemedLayout` rejects `Header` or `Sider` (type error), **stop and report**.

#### Step 8: check standalone behaviour is unchanged

**Gate:** `pnpm build`
**Expect:** typecheck and the production build succeed. The build has no `VITE_WP_ORIGIN`, so embedding is off and the app is the standalone app; every existing test (Vitest now, Playwright in Step 16) is the proof that nothing changed. The embedded path is exercised by the e2e test in Step 14.

### Phase 4: user management on the Users page

A Super Admin creates users, unlinks WordPress accounts and deletes users from the Users sidebar item. Both are Super Admin only, like the rest of that page ([0002](../../docs/architecture/0002-User-Management.md)). The sidebar item and routes are already Super Admin only (`SUPER_ADMIN_ONLY` in `src/app/providers/accessControlProvider.ts` covers every action on `profiles`), so no change there; the database and the edge function enforce the rule.

#### Step 9: migration `0038`

Create `supabase/migrations/0038_wp_sso_admin.sql` with exactly:

```sql
-- 0038_wp_sso_admin: a Super Admin sees each user's email and WordPress link, can unlink, and can delete a user.
-- The sso schema is private (0037), so the first two security definer functions are the only way in.

create function public.admin_list_user_links()
returns table (
  profile_id uuid,
  email      text,
  email_confirmed boolean,
  wp_site    text,
  wp_user_id bigint,
  linked_at  timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'only a Super Admin can list users and their WordPress links' using errcode = '42501';
  end if;

  return query
  select p.id, u.email::text, (u.email_confirmed_at is not null), i.wp_site, i.wp_user_id, i.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join sso.wp_identities i on i.user_id = p.id;
end;
$$;

-- Removes the link and signs the user out everywhere. Their next WordPress login links again by email,
-- so unlinking is how a replaced WordPress account (a new id for the same person) is fixed.
create function public.admin_unlink_wp_identity(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'only a Super Admin can unlink a WordPress account' using errcode = '42501';
  end if;

  delete from sso.wp_identities where user_id = p_user_id;
  if not found then
    raise exception 'this user is not linked to a WordPress account' using errcode = 'P0002';
  end if;

  delete from auth.sessions where user_id = p_user_id;
end;
$$;

-- Deletes the user. profiles, todos and the WordPress link follow through on delete cascade, and the
-- user's sessions with them. This clears someone who signed up with another person's email.
create function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'only a Super Admin can delete a user' using errcode = '42501';
  end if;

  -- A Super Admin cannot delete themselves, so at least one Super Admin always exists.
  if p_user_id = (select auth.uid()) then
    raise exception 'a Super Admin cannot delete themselves' using errcode = '22023';
  end if;

  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_list_user_links() from public, anon;
revoke all on function public.admin_unlink_wp_identity(uuid) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_list_user_links() to authenticated;
grant execute on function public.admin_unlink_wp_identity(uuid) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
```

**Gate:** `pnpm db:reset`
**Expect:** every migration including `0038_wp_sso_admin.sql` applies with no error. `grep -n "admin_list_user_links\|admin_unlink_wp_identity\|admin_delete_user" src/types/database.types.ts` prints a match for each (regenerated types; never hand-edit).

#### Step 10: pgTAP test

Create `supabase/tests/database/sso_admin.test.sql` with exactly:

```sql
-- pgTAP: admin_list_user_links(), admin_unlink_wp_identity() and admin_delete_user() (0038). Super Admin only.
-- Zed is an unconfirmed sign-up (a squatter); Yan is linked to WordPress user 23.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Alice is a User, Bob is a User linked to WordPress user 21, Sam is a Super Admin.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token, email_confirmed_at)
values
  ('a5510000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now()),
  ('b5510000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bob@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now()),
  ('d5510000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now()),
  ('e5510000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'zed@test.local', '', '{}', '{}', now(), now(), '', '', '', '', null),
  ('f5510000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'yan@test.local', '', '{}', '{}', now(), now(), '', '', '', '', now());

update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'd5510000-0000-0000-0000-00000000000d';

insert into sso.wp_identities (wp_site, wp_user_id, user_id)
  values ('https://wp.test', 21, 'b5510000-0000-0000-0000-00000000000b'),
         ('https://wp.test', 23, 'f5510000-0000-0000-0000-00000000000f');
insert into auth.sessions (id, user_id)
  values (gen_random_uuid(), 'b5510000-0000-0000-0000-00000000000b');

-- 1: anon cannot list.
set local role anon;
select throws_ok(
  $$select * from public.admin_list_user_links()$$,
  '42501',
  null,
  'anon cannot list users and links'
);
reset role;

-- Act as Alice (User).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a5510000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a5510000-0000-0000-0000-00000000000a', true);

-- 2-3
select throws_ok(
  $$select * from public.admin_list_user_links()$$,
  '42501',
  null,
  'a User cannot list users and links'
);
select throws_ok(
  $$select public.admin_unlink_wp_identity('b5510000-0000-0000-0000-00000000000b')$$,
  '42501',
  null,
  'a User cannot unlink'
);
reset role;

-- Act as Sam (Super Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d5510000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd5510000-0000-0000-0000-00000000000d', true);

-- 4-5: the list has the email and the link.
select is(
  (select wp_user_id from public.admin_list_user_links() where email = 'bob@test.local'),
  21::bigint,
  'the list shows Bob linked to WordPress user 21'
);
select is(
  (select wp_user_id from public.admin_list_user_links() where email = 'alice@test.local'),
  null::bigint,
  'the list shows Alice as not linked'
);
select is(
  (select email_confirmed from public.admin_list_user_links() where email = 'bob@test.local'),
  true,
  'the list says Bob''s email is confirmed'
);
select is(
  (select email_confirmed from public.admin_list_user_links() where email = 'zed@test.local'),
  false,
  'the list says Zed''s email is not confirmed'
);

-- 6-7: unlink.
select lives_ok(
  $$select public.admin_unlink_wp_identity('b5510000-0000-0000-0000-00000000000b')$$,
  'a Super Admin can unlink Bob'
);
select is(
  (select wp_user_id from public.admin_list_user_links() where email = 'bob@test.local'),
  null::bigint,
  'Bob is now not linked'
);

-- 8: unlinking someone who is not linked.
select throws_ok(
  $$select public.admin_unlink_wp_identity('b5510000-0000-0000-0000-00000000000b')$$,
  'P0002',
  null,
  'unlinking a user who is not linked is an error'
);
reset role;

-- 9: unlinking signed Bob out everywhere.
select is(
  (select count(*) from auth.sessions where user_id = 'b5510000-0000-0000-0000-00000000000b'),
  0::bigint,
  'Bob''s sessions were deleted'
);

-- 10: a new WordPress account for Bob can link again, by email.
set local role service_role;
select is(
  (select linked_user_id from public.sso_link_identity(
    'https://wp.test', 22, 'bob@test.local', 'jti-relink', now() + interval '2 minutes')),
  'b5510000-0000-0000-0000-00000000000b'::uuid,
  'after unlinking, Bob links again with a new WordPress user'
);
reset role;

-- 11: a User cannot delete a user.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a5510000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'a5510000-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.admin_delete_user('e5510000-0000-0000-0000-00000000000e')$$,
  '42501',
  null,
  'a User cannot delete a user'
);
reset role;

-- Act as Sam (Super Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d5510000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd5510000-0000-0000-0000-00000000000d', true);

-- 12: not themselves.
select throws_ok(
  $$select public.admin_delete_user('d5510000-0000-0000-0000-00000000000d')$$,
  '22023',
  null,
  'a Super Admin cannot delete themselves'
);

-- 13-15: the squatter is removed, with their profile; a second delete is an error.
select lives_ok(
  $$select public.admin_delete_user('e5510000-0000-0000-0000-00000000000e')$$,
  'a Super Admin can delete an unconfirmed sign-up'
);
select throws_ok(
  $$select public.admin_delete_user('e5510000-0000-0000-0000-00000000000e')$$,
  'P0002',
  null,
  'deleting a user that is gone is an error'
);
reset role;
select is(
  (select count(*) from auth.users u full join public.profiles p on p.id = u.id
    where u.id = 'e5510000-0000-0000-0000-00000000000e' or p.id = 'e5510000-0000-0000-0000-00000000000e'),
  0::bigint,
  'the user and their profile are gone'
);

-- 16-17: deleting a linked user removes the WordPress link too.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d5510000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd5510000-0000-0000-0000-00000000000d', true);
select lives_ok(
  $$select public.admin_delete_user('f5510000-0000-0000-0000-00000000000f')$$,
  'a Super Admin can delete a linked user'
);
reset role;
select is(
  (select count(*) from sso.wp_identities where user_id = 'f5510000-0000-0000-0000-00000000000f'),
  0::bigint,
  'the WordPress link went with the user'
);

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** every file passes, including `sso_admin.test.sql` (19 tests). If the `auth.sessions` insert fails (column not null or missing), **stop and report**.

#### Step 11: edge function `admin-create-user`

11a. Edit `supabase/config.jsonc`. Find:

```
    "wp-sso": {
      "enabled": true,
      "verify_jwt": false
    }
```

Replace with:

```
    "wp-sso": {
      "enabled": true,
      "verify_jwt": false
    },
    "admin-create-user": {
      "enabled": true,
      "verify_jwt": true
    }
```

11b. Create `supabase/functions/admin-create-user/index.ts` with exactly:

```ts
// admin-create-user edge function: a Super Admin creates a user with no password.
// - verify_jwt = true in config.jsonc (the caller is signed in). The function also asks the database
//   whether the caller is a Super Admin, as the caller, before it uses the service role.
// - POST { email, displayName, roleId, password? } -> 200 { id }.
//   400 invalid_input | invalid_role, 401 unauthorized, 403 forbidden, 409 email_exists, 502 upstream_error.
// - The user is created confirmed and with the given password, or without one (then they sign in only through WordPress) and no email is sent.
// - SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_EMAIL_LENGTH = 254
const MAX_NAME_LENGTH = 100
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 72

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' })
  }

  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (url === '' || anonKey === '' || serviceKey === '') {
    return json(500, { error: 'not_configured' })
  }

  const authorization = req.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) {
    return json(401, { error: 'unauthorized' })
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : ''
  const roleId = typeof body?.roleId === 'string' ? body.roleId : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(email) ||
    displayName.length > MAX_NAME_LENGTH ||
    !UUID_PATTERN.test(roleId) ||
    (password !== '' && (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH))
  ) {
    return json(400, { error: 'invalid_input' })
  }

  // Calls made as the caller: the database decides who is a Super Admin.
  const asCaller = { apikey: anonKey, Authorization: authorization, 'Content-Type': 'application/json' }
  // Calls made with the service role: only after the caller check passed.
  const asService = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  try {
    const check = await fetch(`${url}/rest/v1/rpc/is_super_admin`, {
      method: 'POST',
      headers: asCaller,
      body: '{}',
    })
    if (!check.ok || (await check.json().catch(() => null)) !== true) {
      return json(403, { error: 'forbidden' })
    }

    const created = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST',
      headers: asService,
      body: JSON.stringify({
        email,
        email_confirm: true,
        ...(password === '' ? {} : { password }),
        user_metadata: { display_name: displayName },
      }),
    })
    if (!created.ok) {
      const failure = (await created.json().catch(() => null)) as { error_code?: unknown } | null
      return failure?.error_code === 'email_exists'
        ? json(409, { error: 'email_exists' })
        : json(502, { error: 'upstream_error' })
    }
    const user = (await created.json().catch(() => null)) as { id?: unknown } | null
    if (typeof user?.id !== 'string') {
      return json(502, { error: 'upstream_error' })
    }

    // Name and role go through admin_update_profile, as the caller, so its Super Admin check applies again.
    const updated = await fetch(`${url}/rest/v1/rpc/admin_update_profile`, {
      method: 'POST',
      headers: asCaller,
      body: JSON.stringify({ p_user_id: user.id, p_display_name: displayName, p_role_id: roleId }),
    })
    if (!updated.ok) {
      // Do not leave a half-made user behind.
      await fetch(`${url}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: asService }).catch(
        () => undefined,
      )
      const failure = (await updated.json().catch(() => null)) as { code?: unknown } | null
      return failure?.code === '23503'
        ? json(400, { error: 'invalid_role' })
        : json(502, { error: 'upstream_error' })
    }

    return json(200, { id: user.id })
  } catch {
    return json(502, { error: 'upstream_error' })
  }
}

if (import.meta.main) {
  Deno.serve(handler)
}
```

11c. Create `supabase/functions/admin-create-user/index.test.ts` with exactly:

```ts
// Run with: deno test --allow-env --allow-net supabase/functions/admin-create-user/index.test.ts
// No network: globalThis.fetch is stubbed.
import { assertEquals } from 'jsr:@std/assert@1'
import { handler } from './index.ts'

const ROLE_ID = '30000000-0000-0000-0000-000000000002'
const realFetch = globalThis.fetch

function setEnv() {
  Deno.env.set('SUPABASE_URL', 'http://supabase.test')
  Deno.env.set('SUPABASE_ANON_KEY', 'anon-key')
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
}

interface Call {
  url: string
  method: string
  authorization: string
  body: unknown
}

function stubFetch(impl: (call: Call) => Response) {
  const calls: Call[] = []
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init?.headers)
    const call: Call = {
      url,
      method: init?.method ?? 'GET',
      authorization: headers.get('authorization') ?? '',
      body: typeof init?.body === 'string' && init.body !== '' ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    return Promise.resolve(impl(call))
  }
  return calls
}

function request(body: unknown, authorization: string | null = 'Bearer caller-jwt'): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (authorization !== null) headers.authorization = authorization
  return new Request('http://localhost/admin-create-user', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

const valid = { email: ' New.Hire@Example.com ', displayName: ' New Hire ', roleId: ROLE_ID }
const opts = { sanitizeOps: false, sanitizeResources: false }

function happyUpstream(call: Call): Response {
  if (call.url.endsWith('/rpc/is_super_admin')) return new Response('true', { status: 200 })
  if (call.url.endsWith('/auth/v1/admin/users')) {
    return new Response(JSON.stringify({ id: 'new-id' }), { status: 200 })
  }
  return new Response(null, { status: 204 })
}

Deno.test({
  name: 'a Super Admin creates a user: lowercased email, no password, role set as the caller',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(happyUpstream)
    try {
      const res = await handler(request(valid))
      assertEquals(res.status, 200)
      assertEquals(await res.json(), { id: 'new-id' })
      assertEquals(calls.length, 3)
      assertEquals(calls[0]?.url, 'http://supabase.test/rest/v1/rpc/is_super_admin')
      assertEquals(calls[0]?.authorization, 'Bearer caller-jwt')
      assertEquals(calls[1]?.url, 'http://supabase.test/auth/v1/admin/users')
      assertEquals(calls[1]?.authorization, 'Bearer service-key')
      assertEquals(calls[1]?.body, {
        email: 'new.hire@example.com',
        email_confirm: true,
        user_metadata: { display_name: 'New Hire' },
      })
      assertEquals(calls[2]?.url, 'http://supabase.test/rest/v1/rpc/admin_update_profile')
      assertEquals(calls[2]?.authorization, 'Bearer caller-jwt')
      assertEquals(calls[2]?.body, {
        p_user_id: 'new-id',
        p_display_name: 'New Hire',
        p_role_id: ROLE_ID,
      })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'an initial password is sent to the auth API when given',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(happyUpstream)
    try {
      const res = await handler(request({ ...valid, password: 'initial-pass-1' }))
      assertEquals(res.status, 200)
      assertEquals(calls[1]?.body, {
        email: 'new.hire@example.com',
        email_confirm: true,
        password: 'initial-pass-1',
        user_metadata: { display_name: 'New Hire' },
      })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'a caller who is not a Super Admin is refused and nothing is created',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(() => new Response('false', { status: 200 }))
    try {
      const res = await handler(request(valid))
      assertEquals(res.status, 403)
      assertEquals(await res.json(), { error: 'forbidden' })
      assertEquals(calls.length, 1)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'no bearer token is 401 and nothing is called',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(happyUpstream)
    try {
      const res = await handler(request(valid, null))
      assertEquals(res.status, 401)
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'bad input is 400 and nothing is called',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch(happyUpstream)
    try {
      for (const body of [
        { ...valid, email: 'not-an-email' },
        { ...valid, roleId: 'not-a-uuid' },
        { ...valid, displayName: 'x'.repeat(101) },
        { ...valid, password: 'short' },
        { displayName: 'No email', roleId: ROLE_ID },
      ]) {
        const res = await handler(request(body))
        assertEquals(res.status, 400)
        assertEquals(await res.json(), { error: 'invalid_input' })
      }
      assertEquals(calls.length, 0)
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'an email that already exists is 409',
  ...opts,
  fn: async () => {
    setEnv()
    stubFetch((call) =>
      call.url.endsWith('/auth/v1/admin/users')
        ? new Response(JSON.stringify({ error_code: 'email_exists' }), { status: 422 })
        : happyUpstream(call),
    )
    try {
      const res = await handler(request(valid))
      assertEquals(res.status, 409)
      assertEquals(await res.json(), { error: 'email_exists' })
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'an unknown role is 400 and the half-made user is deleted',
  ...opts,
  fn: async () => {
    setEnv()
    const calls = stubFetch((call) =>
      call.url.endsWith('/rpc/admin_update_profile')
        ? new Response(JSON.stringify({ code: '23503' }), { status: 409 })
        : happyUpstream(call),
    )
    try {
      const res = await handler(request(valid))
      assertEquals(res.status, 400)
      assertEquals(await res.json(), { error: 'invalid_role' })
      const last = calls[calls.length - 1]
      assertEquals(last?.method, 'DELETE')
      assertEquals(last?.url, 'http://supabase.test/auth/v1/admin/users/new-id')
    } finally {
      globalThis.fetch = realFetch
    }
  },
})

Deno.test({
  name: 'GET is 405 and a missing key is 500',
  ...opts,
  fn: async () => {
    setEnv()
    const get = await handler(new Request('http://localhost/admin-create-user'))
    assertEquals(get.status, 405)
    Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY')
    const unconfigured = await handler(request(valid))
    assertEquals(unconfigured.status, 500)
  },
})
```

**Gate:** `pnpm test:fn`
**Expect:** the `exchange-rate`, `wp-sso` and the 8 new `admin-create-user` tests all pass; `git status --short deno.lock` prints nothing.

#### Step 12: data access for the Users page

12a. Append to `src/features/users/api.ts` (keep the existing content; add the import at the top and the code at the end):

Add as the second import line, below `import type { AppSupabaseClient } from '@/shared/supabase'`:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
```

Add at the end of the file:

```ts
export interface CreateUserInput {
  email: string
  displayName: string
  roleId: string
  /** Optional, 8 to 72 characters. Empty or missing: no password, they sign in only through WordPress. */
  password?: string
}

const CREATE_USER_MESSAGES: Record<string, string> = {
  email_exists: 'A user with this email already exists',
  invalid_input: 'Check the email, the display name and the password (8 characters or more)',
  invalid_role: 'That role does not exist',
  forbidden: 'Only a Super Admin can create users',
}

/** Calls the admin-create-user function. The user gets no password; they sign in through WordPress. */
export async function createUser(
  client: AppSupabaseClient,
  input: CreateUserInput,
): Promise<{ id: string }> {
  const { data, error } = await client.functions.invoke<{ id?: string }>('admin-create-user', {
    body: input,
  })
  if (error) {
    let code = ''
    if (error instanceof FunctionsHttpError) {
      const body = (await (error.context as Response).json().catch(() => null)) as {
        error?: unknown
      } | null
      code = typeof body?.error === 'string' ? body.error : ''
    }
    throw new Error(CREATE_USER_MESSAGES[code] ?? 'Could not create the user')
  }
  if (!data?.id) throw new Error('Could not create the user')
  return { id: data.id }
}

/** One row per user: the email and the linked WordPress user, if any. Super Admin only. */
export interface UserLink {
  profileId: string
  email: string
  emailConfirmed: boolean
  wpSite: string | null
  wpUserId: number | null
  linkedAt: string | null
}

export async function listUserLinks(client: AppSupabaseClient): Promise<UserLink[]> {
  const { data, error } = await client.rpc('admin_list_user_links')
  if (error) throw new Error(error.message)
  return data.map((row) => ({
    profileId: row.profile_id,
    email: row.email,
    emailConfirmed: row.email_confirmed,
    wpSite: row.wp_site,
    wpUserId: row.wp_user_id,
    linkedAt: row.linked_at,
  }))
}

/** Removes the WordPress link and signs the user out everywhere. Super Admin only. */
export async function unlinkWordPressIdentity(
  client: AppSupabaseClient,
  userId: string,
): Promise<void> {
  const { error } = await client.rpc('admin_unlink_wp_identity', { p_user_id: userId })
  if (error) throw new Error(error.message)
}

/** Deletes the user, their profile, todos and WordPress link. Super Admin only; not yourself. */
export async function deleteUser(client: AppSupabaseClient, userId: string): Promise<void> {
  const { error } = await client.rpc('admin_delete_user', { p_user_id: userId })
  if (error) throw new Error(error.message)
}
```

12b. Create `src/features/users/hooks.ts` with exactly:

```ts
// React Query hooks for the Users page: the WordPress links, unlinking one, and deleting a user.
import { useInvalidate } from '@refinedev/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteUser, listUserLinks, unlinkWordPressIdentity } from '@/features/users/api'
import { supabase } from '@/shared/supabase'

export const userLinkKeys = { all: ['user-links'] as const }

const STALE_TIME_MS = 30_000

/** Every user's email and WordPress link. */
export function useUserLinks() {
  return useQuery({
    queryKey: userLinkKeys.all,
    queryFn: () => listUserLinks(supabase),
    staleTime: STALE_TIME_MS,
  })
}

/** Unlinks one user, then refreshes the links. */
export function useUnlinkWordPressIdentity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => unlinkWordPressIdentity(supabase, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userLinkKeys.all }),
  })
}

/** Deletes one user, then refreshes the Users list and the links. */
export function useDeleteUser() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (userId: string) => deleteUser(supabase, userId),
    onSuccess: async () => {
      await invalidate({ resource: 'profiles', invalidates: ['list'] })
      await queryClient.invalidateQueries({ queryKey: userLinkKeys.all })
    },
  })
}
```

12c. Create `src/features/users/api.links.test.ts` with exactly:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { createUser, deleteUser, listUserLinks, unlinkWordPressIdentity } from '@/features/users/api'

const input = {
  email: 'a@b.co',
  displayName: 'Ada',
  roleId: '30000000-0000-0000-0000-000000000002',
}

function asClient(client: unknown) {
  return client as AppSupabaseClient
}

describe('createUser', () => {
  it('calls admin-create-user and returns the new id', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { id: 'u1' }, error: null })
    expect(await createUser(asClient({ functions: { invoke } }), input)).toEqual({ id: 'u1' })
    expect(invoke).toHaveBeenCalledWith('admin-create-user', { body: input })
  })

  it('turns the function error code into a readable message', async () => {
    const response = new Response(JSON.stringify({ error: 'email_exists' }), { status: 409 })
    const invoke = vi.fn().mockResolvedValue({ data: null, error: new FunctionsHttpError(response) })
    await expect(createUser(asClient({ functions: { invoke } }), input)).rejects.toThrow(
      'A user with this email already exists',
    )
  })

  it('uses a generic message for any other failure', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: null, error: new Error('network') })
    await expect(createUser(asClient({ functions: { invoke } }), input)).rejects.toThrow(
      'Could not create the user',
    )
  })
})

describe('listUserLinks', () => {
  it('maps the rows', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          profile_id: 'u1',
          email: 'a@b.co',
          email_confirmed: true,
          wp_site: 'https://wp.test',
          wp_user_id: 7,
          linked_at: '2026-11-27T00:00:00Z',
        },
        {
          profile_id: 'u2',
          email: 'c@d.co',
          email_confirmed: false,
          wp_site: null,
          wp_user_id: null,
          linked_at: null,
        },
      ],
      error: null,
    })
    expect(await listUserLinks(asClient({ rpc }))).toEqual([
      {
        profileId: 'u1',
        email: 'a@b.co',
        emailConfirmed: true,
        wpSite: 'https://wp.test',
        wpUserId: 7,
        linkedAt: '2026-11-27T00:00:00Z',
      },
      {
        profileId: 'u2',
        email: 'c@d.co',
        emailConfirmed: false,
        wpSite: null,
        wpUserId: null,
        linkedAt: null,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('admin_list_user_links')
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'nope' } })
    await expect(listUserLinks(asClient({ rpc }))).rejects.toThrow('nope')
  })
})

describe('unlinkWordPressIdentity', () => {
  it('calls admin_unlink_wp_identity', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
    await unlinkWordPressIdentity(asClient({ rpc }), 'u1')
    expect(rpc).toHaveBeenCalledWith('admin_unlink_wp_identity', { p_user_id: 'u1' })
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'not linked' } })
    await expect(unlinkWordPressIdentity(asClient({ rpc }), 'u1')).rejects.toThrow('not linked')
  })
})

describe('deleteUser', () => {
  it('calls admin_delete_user', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
    await deleteUser(asClient({ rpc }), 'u1')
    expect(rpc).toHaveBeenCalledWith('admin_delete_user', { p_user_id: 'u1' })
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'a Super Admin cannot delete themselves' },
    })
    await expect(deleteUser(asClient({ rpc }), 'u1')).rejects.toThrow(
      'a Super Admin cannot delete themselves',
    )
  })
})
```

**Gate:** `pnpm vitest run src/features/users`
**Expect:** the existing `api.test.ts` (2 tests) and `api.links.test.ts` (9 tests) pass.

#### Step 13: the pages

13a. Replace the whole of `src/features/users/routes.tsx` with:

```tsx
import { TeamOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Outlet, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { UserCreate } from '@/features/users/pages/UserCreate'
import { UserEdit } from '@/features/users/pages/UserEdit'
import { UserList } from '@/features/users/pages/UserList'

export const usersFeature: FeatureModule = {
  resource: {
    name: 'profiles',
    list: '/users',
    create: '/users/create',
    edit: '/users/edit/:id',
    meta: { label: 'Users', icon: <TeamOutlined /> },
  },
  routes: (
    <Route
      path="/users"
      element={
        <CanAccess resource="profiles" action="list" fallback={<Navigate to="/" replace />}>
          <Outlet />
        </CanAccess>
      }
    >
      <Route index element={<UserList />} />
      <Route path="create" element={<UserCreate />} />
      <Route path="edit/:id" element={<UserEdit />} />
    </Route>
  ),
}
```

13b. Create `src/features/users/pages/UserCreate.tsx` with exactly:

```tsx
import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { Create, useSelect } from '@refinedev/antd'
import { useQueryClient } from '@tanstack/react-query'
import { Form, Input, Select, message } from 'antd'
import { useNavigate } from 'react-router'
import { createUser } from '@/features/users/api'
import { userLinkKeys } from '@/features/users/hooks'
import { USER_ROLE_ID } from '@/features/users/roles'
import { supabase } from '@/shared/supabase'
import type { Tables } from '@/types/db'

interface FormValues {
  email: string
  display_name: string
  role_id: string
  password?: string
}

export function UserCreate() {
  const navigate = useNavigate()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)

  const { selectProps } = useSelect<Tables<'roles'>>({
    resource: 'roles',
    optionLabel: 'name',
    optionValue: 'id',
  })

  async function onFinish(values: FormValues) {
    setSaving(true)
    try {
      await createUser(supabase, {
        email: values.email,
        displayName: values.display_name,
        roleId: values.role_id,
        password: values.password ?? '',
      })
      await invalidate({ resource: 'profiles', invalidates: ['list'] })
      await queryClient.invalidateQueries({ queryKey: userLinkKeys.all })
      void message.success('User created')
      void navigate('/users')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Could not create the user')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Create saveButtonProps={{ onClick: () => form.submit(), loading: saving }}>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ display_name: '', role_id: USER_ROLE_ID }}
        onFinish={(values: FormValues) => void onFinish(values)}
      >
        <Form.Item
          label="Email"
          name="email"
          rules={[
            { required: true, message: 'Email is required' },
            { type: 'email', message: 'Enter a valid email' },
          ]}
          extra="Use the email of their WordPress account, so they are linked automatically the first time they open Dispatch Tracker in WordPress. No email is sent."
        >
          <Input />
        </Form.Item>
        <Form.Item
          label="Display name"
          name="display_name"
          rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          label="Initial password"
          name="password"
          rules={[
            { min: 8, message: 'Use 8 characters or more' },
            { max: 72, message: 'Use 72 characters or fewer' },
          ]}
          extra="Optional. With one they can sign in with email and password. Leave it empty for someone who signs in only through WordPress."
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Role"
          name="role_id"
          rules={[{ required: true, message: 'Role is required' }]}
        >
          <Select {...selectProps} />
        </Form.Item>
      </Form>
    </Create>
  )
}
```

13c. Replace the whole of `src/features/users/pages/UserList.tsx` with:

```tsx
import { DeleteOutlined, DisconnectOutlined } from '@ant-design/icons'
import { useGetIdentity } from '@refinedev/core'
import { EditButton, List, useTable } from '@refinedev/antd'
import { Button, Popconfirm, Space, Table, Tag, Tooltip, message } from 'antd'
import { useDeleteUser, useUnlinkWordPressIdentity, useUserLinks } from '@/features/users/hooks'
import { SUPER_ADMIN_ROLE_ID } from '@/features/users/roles'
import type { UserRow } from '@/types/db'

export function UserList() {
  const { tableProps } = useTable<UserRow>({
    resource: 'profiles',
    syncWithLocation: true,
    meta: { select: '*, roles(name)' },
    sorters: { initial: [{ field: 'created_at', order: 'asc' }] },
  })
  const { data: links } = useUserLinks()
  const linkByUser = new Map((links ?? []).map((link) => [link.profileId, link]))
  const unlink = useUnlinkWordPressIdentity()
  const deleteUser = useDeleteUser()
  const { data: identity } = useGetIdentity<{ id: string }>()

  return (
    <List>
      <Table {...tableProps} rowKey="id">
        <Table.Column<UserRow>
          dataIndex="display_name"
          title="Display name"
          render={(value: string) => (value === '' ? '(none)' : value)}
        />
        <Table.Column<UserRow>
          title="Email"
          render={(_, record) => {
            const link = linkByUser.get(record.id)
            if (!link) return ''
            return (
              <Space size={4}>
                {link.email}
                {!link.emailConfirmed && (
                  <Tooltip title="This email is not confirmed, so the user cannot be linked to WordPress. If this is a sign-up you do not recognise, delete it.">
                    <Tag color="orange">Unconfirmed</Tag>
                  </Tooltip>
                )}
              </Space>
            )
          }}
        />
        <Table.Column<UserRow>
          title="Role"
          render={(_, record) => (
            <Tag color={record.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}>
              {record.roles?.name ?? 'Unknown'}
            </Tag>
          )}
        />
        <Table.Column<UserRow>
          title="WordPress"
          render={(_, record) => {
            const link = linkByUser.get(record.id)
            if (link?.wpUserId == null) return <Tag>Not linked</Tag>
            return (
              <Tooltip title={`WordPress user ${String(link.wpUserId)} on ${link.wpSite ?? ''}`}>
                <Tag color="green">Linked</Tag>
              </Tooltip>
            )
          }}
        />
        <Table.Column<UserRow>
          dataIndex="created_at"
          title="Created"
          render={(value: string) => new Date(value).toLocaleString()}
          sorter
        />
        <Table.Column<UserRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              {linkByUser.get(record.id)?.wpUserId != null && (
                <Popconfirm
                  title="Unlink this WordPress account?"
                  description="They are signed out. Their next WordPress login links again by email. If this is you, you will be signed out too."
                  okText="Unlink"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => {
                    unlink.mutate(record.id, {
                      onSuccess: () => void message.success('WordPress account unlinked'),
                      onError: (err) => void message.error(err.message),
                    })
                  }}
                >
                  <Button
                    size="small"
                    danger
                    icon={<DisconnectOutlined />}
                    aria-label="Unlink WordPress account"
                    data-testid="btn-unlink"
                  />
                </Popconfirm>
              )}
              {record.id !== identity?.id && (
                <Popconfirm
                  title="Delete this user?"
                  description="Their account, WordPress link and todos are removed. This cannot be undone."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => {
                    deleteUser.mutate(record.id, {
                      onSuccess: () => void message.success('User deleted'),
                      onError: (err) => void message.error(err.message),
                    })
                  }}
                >
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="Delete user"
                    data-testid="btn-delete-user"
                  />
                </Popconfirm>
              )}
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
```

Format the touched files: `pnpm exec prettier --write src/features/users/api.ts src/features/users/api.links.test.ts src/features/users/hooks.ts src/features/users/routes.tsx src/features/users/pages/UserCreate.tsx src/features/users/pages/UserList.tsx`

**Gate:** `pnpm lint && pnpm typecheck && pnpm test`
**Expect:** no lint or type errors; all Vitest files pass. If `Create` does not accept `saveButtonProps` with `onClick`, or the generated `admin_list_user_links` type differs from the mapping in `listUserLinks` (a type error), **stop and report**.

### Phase 5: e2e, CI, docs


#### Step 14: end-to-end test

14a. Replace the whole of `e2e/constants.ts` with:

```ts
export const AUTH_FILE = 'e2e/.auth/user.json'

// WordPress single sign-on tests (e2e/wordpress-sso.spec.ts). The secret must equal WP_SSO_SECRET
// in supabase/functions/.env (see supabase/functions/.env.example and the CI step).
export const E2E_SSO_SECRET = 'e2e-secret-e2e-secret-e2e-secret-0000'
export const E2E_WP_ORIGIN = 'http://wp.test'
export const E2E_APP_ORIGIN = 'http://127.0.0.1:5174'
```

14b. Replace the whole of `playwright.config.ts` with:

```ts
import { defineConfig, devices } from '@playwright/test'
import { E2E_APP_ORIGIN, E2E_WP_ORIGIN } from './e2e/constants'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173'

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'chromium',
      testIgnore: [/global\.setup\.ts/, /wordpress-.*\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
    },
    {
      // The app with VITE_WP_ORIGIN set (second dev server below). No saved login: it signs in through the fake WordPress page.
      name: 'wordpress',
      testMatch: /wordpress-.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: E2E_APP_ORIGIN },
    },
  ],
  webServer: [
    {
      command: 'pnpm dev --host 127.0.0.1 --port 5173 --strictPort',
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'pnpm dev --host 127.0.0.1 --port 5174 --strictPort',
      url: E2E_APP_ORIGIN,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { VITE_WP_ORIGIN: E2E_WP_ORIGIN },
    },
  ],
})
```

14c. Create `e2e/wordpress-sso.spec.ts` with exactly:

```ts
import { expect, test, type Page } from '@playwright/test'
import { E2E_APP_ORIGIN, E2E_WP_ORIGIN } from './constants'
import { ANON_KEY, SUPABASE_URL, b64url, mintToken } from './wordpress'

// Needs: local Supabase, `supabase functions serve --env-file supabase/functions/.env` with WP_SSO_SECRET,
// WP_SSO_ISSUER and WP_SSO_APP_ORIGIN set to the values in e2e/constants.ts, and `pnpm db:reset` seeds.

// A fake WordPress admin page: it embeds the app and answers its token request with `reply`.
async function openFakeWordPress(page: Page, reply: Record<string, unknown>) {
  const html = `<!doctype html><body>
<iframe src="${E2E_APP_ORIGIN}/cleaning-jobs" style="width:100%;height:900px;border:0"></iframe>
<script>
  const reply = ${JSON.stringify({ source: 'dispatch-sso', ...reply })};
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (event.origin !== ${JSON.stringify(E2E_APP_ORIGIN)}) return;
    if (!data || data.source !== 'dispatch-sso' || data.type !== 'request-token') return;
    event.source.postMessage(reply, event.origin);
  });
</script></body>`
  await page.route(`${E2E_WP_ORIGIN}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  )
  await page.goto(`${E2E_WP_ORIGIN}/wp-admin/`)
}

test.describe('function wp-sso', () => {
  const call = (request: import('@playwright/test').APIRequestContext, token: string) =>
    request.post(`${SUPABASE_URL}/functions/v1/wp-sso`, {
      headers: { apikey: ANON_KEY },
      data: { token },
    })

  test('a valid token returns a token_hash, and the same token cannot be used twice', async ({ request }) => {
    const token = mintToken('admin@example.com')
    const first = await call(request, token)
    expect(first.status()).toBe(200)
    expect(typeof ((await first.json()) as { token_hash: unknown }).token_hash).toBe('string')

    const replay = await call(request, token)
    expect(replay.status()).toBe(403)
    expect(await replay.json()).toEqual({ error: 'rejected' })
  })

  test('a token signed with another secret is refused', async ({ request }) => {
    const token = mintToken('admin@example.com')
    const forged = token.slice(0, token.lastIndexOf('.') + 1) + b64url('not-the-signature')
    const res = await call(request, forged)
    expect(res.status()).toBe(401)
  })

  test('an email with no Dispatch user is refused', async ({ request }) => {
    const res = await call(request, mintToken('nobody@example.com', '9'))
    expect(res.status()).toBe(403)
    expect(await res.json()).toEqual({ error: 'no_matching_user' })
  })
})

test.describe('app with a WordPress origin configured', () => {
  test('opened on its own it is the normal standalone app: the login page', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByLabel('Email')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Scheduled Date' })).toHaveCount(0)
  })

  test('inside the WordPress page it signs in and shows the list without the sidebar', async ({ page }) => {
    await openFakeWordPress(page, { type: 'token', token: mintToken('admin@example.com') })
    const frame = page.frameLocator('iframe')
    await expect(frame.getByRole('columnheader', { name: 'Scheduled Date' })).toBeVisible({ timeout: 30_000 })
    await expect(frame.locator('.ant-layout-sider')).toHaveCount(0)
  })

  test('when WordPress says denied the app signs out', async ({ page }) => {
    await openFakeWordPress(page, { type: 'denied' })
    const frame = page.frameLocator('iframe')
    await expect(frame.getByText('Your WordPress session has ended.')).toBeVisible()
    await expect(frame.getByRole('columnheader', { name: 'Scheduled Date' })).toHaveCount(0)
  })

  test('a user with no matching account sees the explanation', async ({ page }) => {
    await openFakeWordPress(page, { type: 'token', token: mintToken('nobody@example.com', '9') })
    const frame = page.frameLocator('iframe')
    await expect(
      frame.getByText('No Dispatch Tracker account matches your WordPress email.'),
    ).toBeVisible()
  })
})
```

14d. Create `e2e/wordpress.ts` (shared by both WordPress specs) with exactly:

```ts
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { E2E_SSO_SECRET, E2E_WP_ORIGIN } from './constants'

function envLocal(key: string): string {
  const match = new RegExp(`^${key}=(.*)$`, 'm').exec(readFileSync('.env.local', 'utf8'))
  return match?.[1]?.trim() ?? ''
}

export const SUPABASE_URL = envLocal('VITE_SUPABASE_URL')
export const ANON_KEY = envLocal('VITE_SUPABASE_ANON_KEY')

export const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url')

// Mints a token the way the Dispatch Tracker plugin does.
export function mintToken(email: string, sub = '7', overrides: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url('{"alg":"HS256","typ":"JWT"}')
  const payload = b64url(
    JSON.stringify({
      iss: E2E_WP_ORIGIN,
      aud: 'dispatch-tracker',
      sub,
      email,
      iat: now,
      exp: now + 60,
      jti: randomBytes(16).toString('hex'),
      ...overrides,
    }),
  )
  const signature = createHmac('sha256', E2E_SSO_SECRET).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${signature}`
}
```

14e. Create `e2e/wordpress-users.spec.ts` with exactly:

```ts
import { expect, test } from '@playwright/test'
import { ANON_KEY, SUPABASE_URL, mintToken } from './wordpress'

// Runs on the main dev server (port 5173, password mode) as the seeded Super Admin, and links the
// new user through the wp-sso function the way the WordPress plugin would. Needs the same setup as
// wordpress-sso.spec.ts. The users it creates stay until `pnpm db:reset`.
const MAIN_APP = 'http://127.0.0.1:5173'

test.use({ baseURL: MAIN_APP })

async function signInAsSuperAdmin(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('superadmin@example.com')
  await page.getByLabel('Password').fill('superadmin-password-123') // local seed only
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page.getByTestId('btn-call-rpc')).toBeVisible()
}

test('a Super Admin creates a user, sees the WordPress link appear, and unlinks it', async ({
  page,
  request,
}) => {
  const email = `new-hire-${String(Date.now())}@example.com`
  await signInAsSuperAdmin(page)

  await page.goto('/users/create')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Display name').fill('New Hire')
  await page.getByRole('button', { name: /save/i }).click()

  // Newest first, 100 per page, so the new row is on the first page however many earlier runs left.
  const listUrl = '/users?current=1&pageSize=100&sorters[0][field]=created_at&sorters[0][order]=desc'
  await expect(page).toHaveURL(/\/users/)
  await page.goto(listUrl)
  const row = page.getByRole('row').filter({ hasText: email })
  await expect(row).toContainText('Not linked')

  // The first WordPress login links by email.
  const linked = await request.post(`${SUPABASE_URL}/functions/v1/wp-sso`, {
    headers: { apikey: ANON_KEY },
    data: { token: mintToken(email, String(Date.now())) },
  })
  expect(linked.status()).toBe(200)

  await page.goto(listUrl)
  await expect(row).toContainText('Linked')
  await expect(row).not.toContainText('Not linked')

  await row.getByTestId('btn-unlink').click()
  await page.getByRole('button', { name: 'Unlink', exact: true }).click()
  await expect(row).toContainText('Not linked')
})

test('a Super Admin deletes a user (this is how a sign-up squatting on an email is cleared)', async ({
  page,
}) => {
  const email = `leaver-${String(Date.now())}@example.com`
  await signInAsSuperAdmin(page)
  await page.goto('/users/create')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: /save/i }).click()

  const listUrl = '/users?current=1&pageSize=100&sorters[0][field]=created_at&sorters[0][order]=desc'
  await page.goto(listUrl)
  const row = page.getByRole('row').filter({ hasText: email })
  await expect(row).toBeVisible()

  await row.getByTestId('btn-delete-user').click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(row).toHaveCount(0)
})

test('creating a user with an email that already exists is refused', async ({ page }) => {
  await signInAsSuperAdmin(page)
  await page.goto('/users/create')
  await page.getByLabel('Email').fill('user@example.com')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page.getByText('A user with this email already exists')).toBeVisible()
})
```

Format: `pnpm exec prettier --write e2e/wordpress.ts e2e/wordpress-users.spec.ts` (together with the files in 14f's format line).

14f. Edit `.github/workflows/ci.yml`. Find (line 68):

```
          printf 'EXCHANGE_API_URL=http://exchange-stub:4010\n' > supabase/functions/.env
```

Replace with:

```
          printf 'EXCHANGE_API_URL=http://exchange-stub:4010\nWP_SSO_SECRET=e2e-secret-e2e-secret-e2e-secret-0000\nWP_SSO_ISSUER=http://wp.test\nWP_SSO_APP_ORIGIN=http://127.0.0.1:5174\n' > supabase/functions/.env
```

(These are test-only values for the CI runner, the same as `e2e/constants.ts`; they are not production secrets.)

Local run: put the same three `WP_SSO_*` lines in your own git-ignored `supabase/functions/.env` and (re)start `supabase functions serve --env-file supabase/functions/.env`.

Format: `pnpm exec prettier --write e2e/constants.ts e2e/wordpress-sso.spec.ts playwright.config.ts` (the two new `e2e/wordpress*.ts` files are formatted in 14e)

**Gate:** `pnpm exec playwright test --project=wordpress`
**Expect:** 10 tests pass (3 function tests, 4 app tests, 3 Users page tests). If the function tests fail with a connection error, the functions server is not running or lacks the `WP_SSO_*` values: **stop and report** (do not edit the test).

#### Step 15: architecture doc and README

15a. Create `docs/architecture/0009-WordPress-Embed.md` with exactly:

```md
# 0009 WordPress embed

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-WordPress-Embed-Master.md` and `.claude/plans/T3C-NNN-WordPress-Embed-Dispatch-Tracker.md`
- Date: 2026-11-27
- Status: implemented
- Builds on: [0001 Role-based access](0001-Role-Based-Access.md)

## Summary

Dispatch Tracker can run inside an iframe in the WordPress admin of tidyteamcleaning and sign people in through WordPress. In production it has no other way in.

## How it works

- One build, two ways in, decided at run time. **Standalone** (no `VITE_WP_ORIGIN`, or not in an iframe): the app exactly as before, with its login page, saved session, full layout and sign-up. **Embedded** (`VITE_WP_ORIGIN` set and the page in an iframe): signs in only through the WordPress parent window.
- The page in WordPress prints the iframe. The app, running in the iframe, sends `postMessage` `request-token` to its parent, addressed to `VITE_WP_ORIGIN` only. The WordPress page answers with a token it signed (HS256, 60 seconds, one use).
- The app accepts a reply only if `event.origin` is the WordPress origin and `event.source` is `window.parent`.
- The app posts the token to the edge function `wp-sso`. The function checks the signature, issuer, audience, lifetime and a one-time `jti`, then calls `public.sso_link_identity()` (service role only), which finds the Dispatch user. The first time it matches by email (ignoring case) and stores the pair (WordPress site, WordPress user id) in `sso.wp_identities`; later logins use the stored pair and ignore the email. The function returns a one-time `token_hash` (Supabase `generate_link`, no email sent) and the app calls `verifyOtp` to get a normal session.
- The session is kept in memory (`persistSession: false`). Every 15 minutes the app asks WordPress again; if WordPress answers `denied`, the app signs out (which revokes the Supabase session).
- Embedded, the app hides its own header and sidebar (WordPress is the navigation) and signs out with local scope, so a person's standalone sessions are not touched.
- What a person may do is still decided by `profiles.role_id`, `has_permission()` and RLS. WordPress roles are not copied.
- A Super Admin creates users and unlinks WordPress accounts on the Users page. **Create** calls the edge function `admin-create-user` (Super Admin only: the gateway checks the JWT and the function asks `is_super_admin()` as the caller): it creates the user confirmed, without a password and without sending an email, then sets display name and role through `admin_update_profile`, and deletes the user again if that fails. **Delete** calls `admin_delete_user()` (not yourself), which removes the user and, through cascading foreign keys, their profile, todos, sessions and WordPress link. **Unlink** calls `admin_unlink_wp_identity()`, which deletes the link and the user's sessions; the next WordPress login links again by email, so this is how a replaced WordPress account is fixed. `admin_list_user_links()` feeds the Email and WordPress columns of the list. All three are Super Admin only.
- Tables live in schema `sso` (not exposed by the API, RLS on, no grants to anon or authenticated), so `app_permissions` does not apply to them.

## Known limits

- The app can run on its own first and WordPress be added later without changing it: existing accounts, with passwords, are linked by email on first use, so nobody signs up again, and the standalone address keeps working. The steps are in the master plan, "Launch sequence".
- The static files are public. Sign-up stays on, but a sign-up has no role and reads nothing (plan `T3C-B39-Backend-Signup-No-Default-Role.md`, to be applied before go-live). Only a user with a **confirmed** email can be linked to WordPress; keep **Confirm email on** in the hosted project.
- A stranger who signs up with an employee's email (never confirmed) blocks creating that employee on the Users page ("email already exists"); a Super Admin deletes the unconfirmed user on the Users page and creates the employee again.
- A person with a password and a role can use the API directly, outside WordPress.
- A WordPress user who edits their email to match a Dispatch user who has **never** logged in can claim that account on first login. Link users in advance or limit who may see the page (master plan, open questions 3 and 4).
- There is no way to ban a user or to change an email from the app yet (use the Supabase dashboard). Remove a leaver from WordPress **and** delete their Dispatch user on the Users page.
- This replaces the limit "no way to create users" in [0002](0002-User-Management.md); the rest of that document still holds.
- If the shared secret leaks, anyone can sign in as any existing Dispatch user until it is rotated on both sides.
```

15b. Edit `README.md`:

- Find `  functions/exchange-rate/     edge function + Deno tests` and replace with:

```
  functions/exchange-rate/     edge function + Deno tests
  functions/wp-sso/            edge function: WordPress token to Supabase login token (+ Deno tests)
  functions/admin-create-user/ edge function: a Super Admin creates a user without a password (+ Deno tests)
```

- Find the end of the long "Architecture changes are documented" paragraph, the text `Code layout: [0008 Feature folders](docs/architecture/0008-Feature-Folders.md).` and replace with:

```
Code layout: [0008 Feature folders](docs/architecture/0008-Feature-Folders.md). Embedding in the WordPress admin and signing in through it: [0009 WordPress embed](docs/architecture/0009-WordPress-Embed.md) (set `VITE_WP_ORIGIN` at build time to allow embedding; the standalone app is unchanged; the function needs `WP_SSO_SECRET`, `WP_SSO_ISSUER`, `WP_SSO_APP_ORIGIN`, see `supabase/functions/.env.example`).
```

15c. Edit `.env.example`. Find `VITE_SUPABASE_ANON_KEY=` and replace with:

```
VITE_SUPABASE_ANON_KEY=
# Allow the app to be embedded in this WordPress site's admin (an origin, no path). Leave unset to turn it off.
# The standalone app is the same either way. See docs/architecture/0009-WordPress-Embed.md.
# VITE_WP_ORIGIN=https://your-wordpress-site.example
```

**Gate:** `pnpm exec prettier --check docs/architecture/0009-WordPress-Embed.md README.md`
**Expect:** all files formatted (if not, run `--write` on those two files only and re-run).

#### Step 16: full gate

**Gate:** `pnpm test:all`
**Expect:** lint, typecheck, Vitest, pgTAP, Deno and Playwright (both projects) all pass. The functions server must be running with the `WP_SSO_*` values (Step 14). Any failure: stop and report.

## Rollback

Nothing is deployed by this plan. To undo locally before merge: `git switch main && git branch -D feat/T3C-NNN-WordPress-Embed && pnpm db:reset`. If `0037` or `0038` has been applied to a shared or hosted database, do not edit them: add a later migration that runs `drop function public.admin_list_user_links(); drop function public.admin_unlink_wp_identity(uuid); drop function public.sso_link_identity(text, bigint, text, text, timestamptz); drop schema sso cascade;`. Deploying the edge functions is not part of this plan; to remove them later, `supabase functions delete wp-sso` and `supabase functions delete admin-create-user`.

## Conventional commits

Branch: `feat/T3C-NNN-WordPress-Embed` (cut from `main`; retarget the PR if the main branch is `feat/supabase-refine-starter`). Stage explicit paths only. Every commit ends with the footer lines:

```
Refs: T3C-NNN
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `docs(plans): add the WordPress embed plans`. Stage: the two plan files `.claude/plans/T3C-NNN-WordPress-Embed-Master.md` and `.claude/plans/T3C-NNN-WordPress-Embed-Dispatch-Tracker.md` (skip if already committed).
2. `feat(db): add the WordPress single sign-on link table` (after Step 1). Stage: `supabase/migrations/0037_wp_sso.sql`, `src/types/database.types.ts`.
3. `test(db): cover the WordPress single sign-on link` (after Step 2). Stage: `supabase/tests/database/sso.test.sql`.
4. `feat(functions): add the wp-sso edge function` (after Step 3). Stage: `supabase/config.jsonc`, `supabase/functions/wp-sso/index.ts`, `supabase/functions/wp-sso/index.test.ts`, `supabase/functions/.env.example`. Code and its Deno tests are one commit so no commit leaves the suites red.
5. `feat(web): sign in through the WordPress admin iframe` (after Step 8). Stage: `src/vite-env.d.ts`, `src/shared/embed.ts`, `src/shared/supabase.ts`, `src/app/App.tsx`, `src/app/WordPressGate.tsx`, `src/app/WordPressGate.test.tsx`, `src/app/providers/wordpressSso.ts`, `src/app/providers/wordpressSso.test.ts`. Code and its unit tests are one commit so no commit leaves the suites red.
6. `feat(db): let a Super Admin list and unlink WordPress links` (after Step 9). Stage: `supabase/migrations/0038_wp_sso_admin.sql`, `src/types/database.types.ts`.
7. `test(db): cover listing and unlinking WordPress links` (after Step 10). Stage: `supabase/tests/database/sso_admin.test.sql`.
8. `feat(functions): add the admin-create-user edge function` (after Step 11). Stage: `supabase/config.jsonc`, `supabase/functions/admin-create-user/index.ts`, `supabase/functions/admin-create-user/index.test.ts`.
9. `feat(web): create users and unlink WordPress accounts` (after Step 13). Stage: `src/features/users/api.ts`, `src/features/users/api.links.test.ts`, `src/features/users/hooks.ts`, `src/features/users/routes.tsx`, `src/features/users/pages/UserCreate.tsx`, `src/features/users/pages/UserList.tsx`.
10. `test(e2e): cover the WordPress single sign-on and user management` (after Step 14). Stage: `e2e/constants.ts`, `e2e/wordpress.ts`, `e2e/wordpress-sso.spec.ts`, `e2e/wordpress-users.spec.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`.
11. `docs(web): document the WordPress embed` (after Step 15; `AGENTS.md` does not change). Stage: `docs/architecture/0009-WordPress-Embed.md`, `README.md`, `.env.example`.

PR title: `feat(web): sign in through the WordPress admin iframe` (72 characters or fewer). Body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Merge before the WordPress PR.
