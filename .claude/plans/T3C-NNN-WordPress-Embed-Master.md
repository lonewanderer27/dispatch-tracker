# T3C-NNN Embed Dispatch Tracker in the WordPress admin (master plan)

> **Status: Draft, not approved.**
>
> **This is the master plan. It holds the design, the security model and the contract between the two repositories. It has no code.** The code is in two child plans, one per repository:
>
> | Repo | Plan | Contains |
> | --- | --- | --- |
> | `dispatch-tracker` (this repo) | `.claude/plans/T3C-NNN-WordPress-Embed-Dispatch-Tracker.md` | migrations, edge functions `wp-sso` and `admin-create-user`, SPA embed mode, Users page (create user, unlink), tests, doc 0009 |
> | `dispatch-tracker` (separate, independent) | `.claude/plans/T3C-B39-Backend-Signup-No-Default-Role.md` | sign-ups get no role and no access; **implement before go-live** |
| `tidyteamcleaning` (WordPress, DDEV) | `tidyteamcleaning/.claude/plans/T3C-NNN-WordPress-Embed-Plugin.md` | plugin **Dispatch Tracker** (`dispatch-tracker`), PHP test, local config |
>
> **For the implementer:** read this file first, then run the child plans in the order of "Order of work". Both child plans must agree with "The contract" below. If a child plan and the contract disagree, **stop and report**. Do not `git add -A`, commit or push unless asked.

## Why

Source: owner request in conversation (2026-11-27). Show one page of Dispatch Tracker (first: Cleaning Jobs) inside the WordPress admin of tidyteamcleaning, in an iframe. The owner wants to match the WordPress user to the Dispatch user **by email**, and wants Dispatch Tracker to be **reachable through the WordPress admin only**, not on its own.

## Facts (verified 2026-11-27)

1. **Dispatch Tracker** is a static React SPA (Vite) plus Supabase. Today it signs in with email and password (`src/app/providers/authProvider.ts:11`), keeps the session in browser storage (`src/shared/supabase.ts:16`, default `createClient`) and has public `/login` and `/register` routes (`src/app/App.tsx:61-62`). It has no server of its own. Every security rule is enforced by Postgres RLS and `has_permission()` (architecture [0001](../../docs/architecture/0001-Role-Based-Access.md)).
2. Users are **not created by the app**: "There is no way to create or delete users or roles from the app" ([0002](../../docs/architecture/0002-User-Management.md)). Roles (Admin, User, Super Admin) live in `profiles.role_id`. `profiles` has no email column; the email is in `auth.users`.
3. The only edge function is `exchange-rate` (`supabase/functions/exchange-rate/index.ts`), plain `fetch`, `Deno.serve`, tested by stubbing `fetch`.
4. **WordPress** (`tidyteamcleaning`, `main`, one commit `9ecdf90 build: init project with ddev`): the whole WordPress 7.1.5 core is committed, with DDEV (`.ddev/config.yaml`: name `tidyteamcleaning`, PHP 8.4, nginx-fpm, MariaDB 11.8). `wp-content/plugins` holds only `akismet` and `hello.php`. There is **no `.gitignore`**. **`wp-config.php` is committed and contains the salts**, so no secret may be added to it.
5. Local WordPress URL is `https://tidyteamcleaning.ddev.site` (DDEV default). The production domains are **not known** (see open questions 1 and 2).

## The idea in one picture

```
 WordPress admin page (https://WP)                 Dispatch SPA (https://APP), inside <iframe>
 -------------------------------                   ---------------------------------------------
 1. user is logged in to WP, has capability
 2. page prints <iframe src=APP/cleaning-jobs>
                                                    3. SPA loads, sees it is in an iframe
                                    <-- postMessage {request-token}  (targetOrigin = WP)
 4. WP script checks event.origin == APP
    POST admin-ajax (nonce + capability check)
    WP signs a 60 s JWT {iss, aud, sub=WP id, email, jti}
                  postMessage {token}  (targetOrigin = APP) -->
                                                    5. SPA verifies event.origin == WP, event.source == parent
                                                    6. SPA POSTs the JWT to the edge function wp-sso
                                                       wp-sso: verify HMAC, iss, aud, exp, one-time jti
                                                       find or bind the Supabase user (email, first time only)
                                                       return a one-time token_hash (no password, no session yet)
                                                    7. SPA supabase.auth.verifyOtp(token_hash) -> normal Supabase session
                                                       (kept in memory only), RLS applies as usual
 every 15 min: SPA asks again (step 3). If WP says "denied" the SPA signs out.
```

WordPress only **proves who the person is**. What the person may do is still decided by Dispatch (`profiles.role_id`, RLS). WordPress roles are never copied into Dispatch.

## Decisions already made (do not reopen)

1. **Mechanism: signed token plus `postMessage` handshake plus a Supabase edge function that mints a normal session.** Not a URL token (it would land in logs, history and `Referer`), not a shared cookie, not an anon-key bypass.
2. **Matching by email, once.** The first successful login binds the pair (WordPress site URL, WordPress user id) to the Dispatch user whose `auth.users.email` equals the token email, ignoring case. After that the pair is the identity and the email in later tokens is **ignored**. So changing an email in WordPress cannot move someone onto another Dispatch account. One Dispatch user can be bound to only one WordPress user (unique). No match means no login: **users are never auto-created**.
3. **Public sign-up stays on, and a sign-up has no role.** Anyone can sign up, but they get **no role** and can read nothing until a Super Admin gives them one (separate plan `T3C-B39-Backend-Signup-No-Default-Role.md`, which must be implemented **before go-live**). Users created by a Super Admin on the Users page have a confirmed email and an **optional** initial password (left empty for people who will only ever use WordPress). Only a user whose email is **confirmed** can be linked to a WordPress account, and the hosted project must have **Confirm email on**.
4. **One build, two ways in, decided at run time.** The app is **standalone** (exactly as it is today: login page, saved session, full layout, sign-up) unless `VITE_WP_ORIGIN` is set **and** the page runs inside an iframe, in which case it is **embedded**: it signs in only through the WordPress parent window whose origin is `VITE_WP_ORIGIN`. The standalone address keeps working the same as before; embedding is an addition, not a replacement.
5. **An embedded session lives in memory only** (`persistSession: false`): closing the tab or reloading the WordPress page ends it and a new handshake runs. Embedded sign-out uses local scope, so it never ends the same person's standalone sessions.
6. **Token:** JWT, `HS256`, one shared secret of at least 32 characters, lifetime 60 s (the function accepts at most 120 s), single use (`jti`), `aud` fixed to `dispatch-tracker`.
7. **Who gets a token in WordPress:** users with capability `manage_options` (Administrators), checked on every token request, plus a nonce. See open question 3.
8. **Embedded look:** when embedded the app hides its own header and sidebar (WordPress is the navigation). Each embedded page is one entry in a whitelist in the Dispatch Tracker plugin; the first is Cleaning Jobs (`/cleaning-jobs`).
9. **Secrets never go in committed files.** WordPress reads them from the environment (`getenv`), because `wp-config.php` is committed.
10. **Hosting recommendation:** serve Dispatch on a **subdomain of the same registrable domain** as WordPress (for example `dispatch.<site-domain>`). Browsers then treat the iframe as same-site, so no third-party cookie or storage blocking. Not required for correctness (the session is in memory), but it avoids surprises.
11. **The WordPress side is one custom plugin named "Dispatch Tracker" and it is the primary integrator.** Everything WordPress does for the app (settings, the page whitelist, the admin menu and iframe, the browser handshake, the token signing) lives in that plugin, one file per concern, and any later WordPress-side integration is added there as another module, never in the theme, `wp-config.php` or another plugin. Folder `wp-content/plugins/dispatch-tracker/`; menu "Dispatch Tracker"; admin page `admin.php?page=dispatch-tracker`.

12. **Users are created and unlinked from the app's Users page, by a Super Admin.** "Create user" makes a Dispatch user with the employee's email, display name and role, an optional initial password, no email sent (edge function `admin-create-user`). "Unlink" removes the WordPress link and signs the user out everywhere (`admin_unlink_wp_identity`). "Delete" removes the user entirely, their link included (`admin_delete_user`; not yourself), which is also how a sign-up squatting on an employee's email is cleared; the next WordPress login links again by email. The WordPress plugin does **not** create or unlink anything: it only signs tokens. Creating the user first, with the right email, means the employee's first WordPress login finds a match straight away.

13. **The app launches first, on its own; WordPress is added later without changing it, and nobody signs up again.** People have accounts with passwords from the start (you create them on the Users page with an initial password, or they sign up and you give them a role). When the WordPress side goes live, the same accounts are **linked by email on first use**: nobody is recreated, each person keeps their role and everything they could see, and the standalone address keeps working exactly as before. See "Launch sequence".

### Open questions (do not block)

1. Production domain of WordPress and of Dispatch Tracker (decides `VITE_WP_ORIGIN`, `WP_SSO_ISSUER`, `WP_SSO_APP_ORIGIN`, the plugin's `DISPATCH_APP_URL`).
2. Where the SPA is hosted (decides how the `Content-Security-Policy: frame-ancestors` header is set; see "Production checklist").
3. Should only some WordPress users (a custom capability or role) see Dispatch Tracker, instead of every Administrator? Changing it is one constant in the plugin.
4. Link on first login by email (this plan) or link in advance by a Super Admin? The first is simpler; the second removes the window in which a WordPress user whose email was edited could claim a not-yet-linked Dispatch account. Both are the same function in the database.
5. Should a Super Admin be able to sign in through WordPress? Today yes, because otherwise nobody could use the Users page in production. Break-glass is the Supabase dashboard.
6. WordPress core being committed with `wp-config.php` and salts is a repo-hygiene risk; fixing it is a separate ticket.
7. With sign-up on, a person with a password and a role can use the API directly. If WordPress must be the **only** way in, a role would have to take effect only for accounts that signed in through WordPress (for example a flag set by `wp-sso`, checked in `has_permission`). Not planned; decide before treating the embed as an access boundary.
8. (Decided: the standalone app keeps its email and password sign-in after WordPress goes live; see decision 4.) Open only if you later want to retire it: that would be a build setting that turns the standalone sign-in off.

## What this does and does not protect (be honest about it)

| Threat | Result |
| --- | --- |
| Someone opens the Dispatch URL directly | They get the normal login page, as before: only people with an account can sign in, and anyone who signs up has **no role** and reads nothing (the sign-up plan). The embed adds no new way in for them. |
| Another website embeds the app in an iframe | The host sends `frame-ancestors <WP origin>` so the browser refuses; and even if it did not, an embedded app accepts a token only from `VITE_WP_ORIGIN`, so the other site cannot sign anyone in. |
| A stranger signs up with an employee's email | With Confirm email on they cannot confirm it, so the account is unusable and **cannot be linked** to WordPress (the link function needs a confirmed email). It does block creating that employee on the Users page ("email already exists"); a Super Admin deletes the unconfirmed user on the Users page and creates the employee again. |
| Someone who signed up with a password is later given a role | They can use the app's API directly with that password, outside WordPress. The embed protects the **web UI**, not the API. Making WordPress the only way in is open question 7. |
| Someone embeds Dispatch in their own site | The browser refuses (`frame-ancestors`), and even if it did not, the SPA only talks to `VITE_WP_ORIGIN`, so it never receives a token. |
| Token stolen from a WordPress response | Valid for 60 s and for one use. |
| Token replayed | Rejected: `jti` is stored and unique. |
| Forged token | Rejected: HMAC check; `alg` must be `HS256` exactly; `iss`, `aud`, `exp` checked. |
| WordPress user edits their email to a Dispatch user's email | Blocked if that Dispatch user is already linked (unique), or if the WordPress user is already linked (email ignored). **Not blocked for a Dispatch user who has never logged in**: see open question 4. |
| The shared secret leaks | Anyone can sign in as any **existing** Dispatch user. Rotate the secret on both sides at once. Keep it out of git and out of `wp-config.php`. |
| A WordPress Administrator is compromised | They can get into Dispatch as the Dispatch user matching their account only. They cannot choose another email (the email comes from their WordPress profile at token time, and the link is by id after the first time). |
| Someone removed from WordPress | Their open Dispatch session is signed out at the next 15-minute check, and the Supabase session is revoked. Without a page open, their session was in memory only and is gone. |
| The browser is compromised (XSS in Dispatch) | Out of reach of this design. Same as before: RLS limits what the session can do. |

It does **not** make the URL secret or unreachable: the static files are public. That is fine, because the files contain no data and no credentials.

## Contract between the two repositories

Both child plans copy these values. Change them here first.

**Token (WordPress signs, `wp-sso` verifies).** `HS256` JWT.

- Header: `{"alg":"HS256","typ":"JWT"}`.
- Payload (key order as shown): `iss` (string, WordPress `home_url()` without trailing slash, for example `https://tidyteamcleaning.ddev.site`), `aud` (`"dispatch-tracker"`), `sub` (string of digits, the WordPress user id), `email` (string), `iat` (integer seconds), `exp` (integer seconds, `iat + 60`), `jti` (32 lowercase hex characters).
- Signature: HMAC-SHA256 of `base64url(header) + "." + base64url(payload)` with the shared secret; all parts base64url without padding.
- **Shared test vector** (secret `test-secret-test-secret-test-secret-0000`, `iss` `https://wp.test`, `sub` `7`, `email` `a@b.co`, `iat` `1700000000`, `exp` `1700000060`, `jti` `00000000000000000000000000000001`). Both repos' tests must accept or produce exactly this string:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL3dwLnRlc3QiLCJhdWQiOiJkaXNwYXRjaC10cmFja2VyIiwic3ViIjoiNyIsImVtYWlsIjoiYUBiLmNvIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDAwNjAsImp0aSI6IjAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAxIn0.Ya37YnH3UQyAVLe3NdLilggKSrBqGmOm025Xcb6Dcqk
```

**Messages** (`window.postMessage`; the data is always an object with `source: "dispatch-sso"`):

| From, to | `type` | Extra fields | Sent with `targetOrigin` |
| --- | --- | --- | --- |
| iframe, WordPress page | `request-token` | none | the WordPress origin (`VITE_WP_ORIGIN`) |
| WordPress page, iframe | `token` | `token` (string) | the origin of the message it answers (the Dispatch origin) |
| WordPress page, iframe | `denied` | none | same |

Receivers check `event.origin` against the one expected origin **and** `event.source` against the one expected window (`window.parent` in the iframe, the iframe's `contentWindow` in WordPress). They ignore everything else.

**Edge function** `POST {SUPABASE_URL}/functions/v1/wp-sso`, JSON body `{ "token": "<jwt>" }`.

| Status | Body | Meaning |
| --- | --- | --- |
| 200 | `{ "token_hash": "<string>" }` | The SPA then calls `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })`. |
| 401 | `{ "error": "invalid_token" }` | Bad signature, claims or lifetime. |
| 403 | `{ "error": "no_matching_user" }` | No Dispatch user has that email (and the WordPress user is not linked). |
| 403 | `{ "error": "rejected" }` | Replayed token, or the Dispatch user is linked to a different WordPress user. |
| 405, 500, 502 | `{ "error": "..." }` | Wrong method, missing configuration, upstream failure. |

**Configuration** (one row per value; secrets are never committed):

| Name | Where | Value |
| --- | --- | --- |
| `WP_SSO_SECRET` | Supabase function secret; **same value** as `DISPATCH_SSO_SECRET` | random, 32 characters or more |
| `DISPATCH_SSO_SECRET` | WordPress environment (`getenv`) | same value |
| `WP_SSO_ISSUER` | Supabase function secret | exactly the token `iss`, for example `https://tidyteamcleaning.com.au` |
| `WP_SSO_APP_ORIGIN` | Supabase function secret | the Dispatch origin (used for CORS) |
| `DISPATCH_APP_URL` | WordPress environment | Dispatch base URL, no trailing slash, for example `https://dispatch.tidyteamcleaning.com.au` |
| `VITE_WP_ORIGIN` | Dispatch build env | the WordPress origin, for example `https://tidyteamcleaning.com.au`; leave unset to turn embedding off |

## Launch sequence: the app first, WordPress later

**Why this works without anyone signing up again.** Linking needs only a user with a **confirmed email** that matches the WordPress user's email (case ignored). It does not matter whether the account has a password. The first time a person opens "Dispatch Tracker" in the WordPress admin, the link is made automatically and they land on the same account, with the same role, as before. The standalone address is the same app and keeps working, with the same login.

**Launch 1: the app on its own.**
1. Apply the sign-up plan (new sign-ups have no role) and, in the hosted Supabase project, turn **Confirm email ON**.
2. Deploy all migrations, the embed ones included (`0037`, `0038`, `0040`). They are additive and the single sign-on parts stay dormant. The `wp-sso` function is not needed yet.
3. Deploy the app. If you already know the WordPress origin, build it **with `VITE_WP_ORIGIN` set** now: embedding stays dormant (no plugin, no iframe) and launch 2 then needs no app redeploy. Otherwise build without it and rebuild once at launch 2.
4. Create the accounts yourself on the Users page: email, display name, role and an **initial password** to hand over. Or let people sign up (they see "Your account has no access yet") and give them a role on the Users page.
5. Keep the emails right from day one: use each person's **WordPress email**. The Users page shows an **Unconfirmed** tag on any email that is not confirmed (such an account cannot be linked later); fix it by deleting and recreating it, or by confirming it in the Supabase dashboard.

**Before launch 2: reconcile (a short checklist, no code).**
1. List the WordPress users who should see Dispatch Tracker (Users screen, or `wp user list --fields=ID,user_email,roles`).
2. Compare with the Users page "Email" column, ignoring case. Every one of them needs a Dispatch user with the **same, confirmed** email.
3. A mismatch is fixed by changing the **WordPress** profile email (the app does not edit emails yet), or by creating the missing Dispatch user.
4. Decide who will see the menu: the plugin shows it to WordPress Administrators only (open question 3). Dispatch users with no WordPress account simply keep using the standalone address.

**Launch 2: WordPress goes live.**
1. Set the function secrets (`WP_SSO_SECRET`, `WP_SSO_ISSUER`, `WP_SSO_APP_ORIGIN`) and deploy `wp-sso`. If the app was built without `VITE_WP_ORIGIN`, rebuild it with it now.
2. Activate the plugin with its two settings. Nothing changes for anyone yet except the new menu for WordPress Administrators.
3. Pilot with yourself: open the menu in the WordPress admin. **Expect:** the Cleaning Jobs list, and on the Users page your row says **Linked**.
4. Tell people they can now also open Dispatch Tracker from the WordPress admin menu. Each person's first open links them. Watch the WordPress column of the Users page turn **Linked**. Someone whose email does not match sees "No Dispatch Tracker account matches your WordPress email": go back to the reconcile step.

**Rollback.** Deactivate the plugin (the menu disappears). The app, its logins and every password are untouched, and any links stay and do no harm. Nobody loses an account at any point.

## Out of scope

- Creating Dispatch users **from WordPress** (the plugin never creates users; a Super Admin does it on the Users page).
- Mapping WordPress roles to Dispatch roles; linking a user in advance by WordPress id (linking stays by email at first login); banning a user and editing a user's email from the app.
- Choosing or configuring the Dispatch hosting; DNS; TLS.
- Embedding pages other than Cleaning Jobs (adding one is one line in the plugin whitelist).
- Hardening the WordPress repo (`.gitignore` beyond the one line the plugin plan adds, salts in git).
- Data migration; nothing existing changes for standalone use.

## Order of work

1. Run the Dispatch Tracker plan (`T3C-NNN-WordPress-Embed-Dispatch-Tracker.md`) completely, including its tests. Its e2e test fakes WordPress, so it does not need the other repo.
2. Run the WordPress plan (`T3C-NNN-WordPress-Embed-Plugin.md`). Its PHP test uses the shared test vector, so it does not need the other repo either.
3. **Joint check on a developer machine** (the only step that needs both):
   1. In `dispatch-tracker`: `pnpm db:start`, `pnpm db:reset`. Put in `supabase/functions/.env` (git-ignored): `WP_SSO_SECRET=<a 32+ character value>`, `WP_SSO_ISSUER=https://tidyteamcleaning.ddev.site`, `WP_SSO_APP_ORIGIN=http://127.0.0.1:5174`. Run `supabase functions serve --env-file supabase/functions/.env` in one terminal.
   2. In another terminal: `VITE_WP_ORIGIN=https://tidyteamcleaning.ddev.site pnpm dev --host 127.0.0.1 --port 5174 --strictPort`.
   3. In `tidyteamcleaning`: put the same secret and `DISPATCH_APP_URL=http://127.0.0.1:5174` in `.ddev/config.local.yaml` (see the plugin plan), `ddev restart`, activate the plugin `dispatch-tracker`, make sure a WordPress Administrator has the email `admin@example.com` (the seeded local Dispatch admin).
   4. Open `https://tidyteamcleaning.ddev.site/wp-admin/admin.php?page=dispatch-tracker`. **Expect:** the Cleaning Jobs list appears inside the page with no app sidebar. Then open `http://127.0.0.1:5174/cleaning-jobs` directly. **Expect:** the normal login page (the standalone app, unchanged), and after signing in with a password, the full app with its sidebar.
   5. Mixed content: the WordPress page is `https` and the SPA is `http` here. If the browser blocks the iframe, run the SPA through `ddev` or any local `https` proxy and change the two origins; stop and report if you cannot.

## Production checklist (not code; do before go-live)

- Supabase hosted project: sign-ups stay **on**, **Confirm email ON** (required: the link function only matches confirmed emails), the sign-up plan applied (new sign-ups have no role), email provider kept on (the token exchange uses it), set function secrets `WP_SSO_SECRET`, `WP_SSO_ISSUER`, `WP_SSO_APP_ORIGIN`, deploy `wp-sso` (`supabase functions deploy wp-sso --no-verify-jwt`), set JWT expiry to 3600 or less.
- SPA host response headers: `Content-Security-Policy: frame-ancestors <WP origin>` (only that origin), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`. Do **not** send `X-Frame-Options`.
- WordPress host: secret and `DISPATCH_APP_URL` in the server environment, not in files; the site must be `https`.
- Create the Dispatch users on the Users page (a Super Admin; email confirmed, no email sent; an initial password only for people who will use the app on its own first) with the same email as their WordPress profile. Create the first Super Admin in the Supabase dashboard (without a password), because nobody can use the Users page yet.
- Rotate `WP_SSO_SECRET` and `DISPATCH_SSO_SECRET` together if either is ever exposed.

## Rollback

Both sides are additive. Deactivate the plugin in WordPress (the menu disappears and no token can be minted), (the app and its logins are untouched). The database objects (`sso` schema, `public.sso_link_identity`) can stay; to remove them, add a later migration that drops them (never edit `0037`).

## Conventional commits

One branch per repository, each with its own PR; the Dispatch PR merges first. Branch names: `feat/T3C-NNN-WordPress-Embed` in both. Commit lists are in the child plans. This master plan is committed in `dispatch-tracker` as `docs(plans): add the WordPress embed master plan` (stage `.claude/plans/T3C-NNN-WordPress-Embed-Master.md`; footer `Refs: T3C-NNN`).
