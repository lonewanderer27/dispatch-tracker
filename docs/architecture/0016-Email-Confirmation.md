# 0016 Email confirmation

- Ticket: T3C-F51
- Plan: `.claude/plans/T3C-F51-Email-Confirmation-Flow.md`
- Date: 2026-12-03
- Status: implemented (local). **UAT has Confirm email on, but its emails are unbranded.** Supabase's built-in mailer cannot send the branded template (see "Who sends the email"), so the subject and body on UAT are Supabase's default. The branded template waits for a custom SMTP sender. Prod is not built.
- Builds on: [0001 Role-based access](0001-Role-Based-Access.md), [0002 User management](0002-User-Management.md), [0010 Branding](0010-Branding.md), [0015 UAT deployment](0015-UAT-Deployment.md)

## Summary

A new sign-up must confirm its email address before it can sign in. The email carries The Tidy Team
branding. Confirming is separate from role assignment.

## Two gates, kept separate

1. **Identity: email confirmation.** `auth.email.enable_confirmations = true` in
   `supabase/config.jsonc` locally. On UAT it is the **Confirm email** switch in the Supabase dashboard,
   because `db push` does not push auth settings. Until the person clicks the link in the email, signing
   in fails with "Email not confirmed".
2. **Authorisation: a role.** Unchanged. A Super Admin gives the profile a role on the Users page
   (`admin_update_profile`). A signed-in user with no role sees only "Your account has no access yet".

Neither gate reads or writes the other. Confirming an email never gives a role, and giving a role does not
confirm an email. The `profiles` row is created when the person signs up (before they confirm), so a Super
Admin can see it and assign a role early; the person still cannot sign in until they confirm.

## How it works

- `authProvider.register` calls `supabase.auth.signUp`. With confirmations on there is no session, so the
  app shows "Check your email to confirm your account" and returns to `/login`.
- The link in the email goes to the auth server, which verifies it and sends the person to the Site URL,
  signed in. Auth only redirects to URLs in its allow list (the Site URL and the Redirect URLs).

## The branded email

- `supabase/templates/confirmation.html` is the email body, with the subject set in
  `supabase/config.jsonc` (`auth.email.template.confirmation`). It uses the brand colours from
  [0010](0010-Branding.md): berry header band, cocoa text, near-white ground, a gold sparkle character.
- It is plain HTML with inline CSS and tables, because email clients cannot load our fonts or style
  sheets: the wordmark falls back to Impact and the text to the system sans font. It has no images, so
  nothing is blocked or needs a public URL.
- `{{ .ConfirmationURL }}` and `{{ .Email }}` are Supabase variables; do not remove them.
  `src/shared/brand/emailTemplates.test.ts` fails if the link, the brand colours or the "an administrator
  gives access" line go missing, or if the file starts loading something from the network.
- Locally the file is used as soon as the stack restarts. On a hosted project the template is **not**
  pushed: paste the subject and HTML into the dashboard (Authentication, Email Templates, Confirm sign
  up) whenever the file changes. See [deployment](../deployment.md).

## Who sends the email

- **Local:** `supabase start` runs a mail catcher (Mailpit). Open `http://127.0.0.1:54324` to read every
  email the local auth server sends. Nothing leaves the machine. `e2e/mailbox.ts` reads it through
  Mailpit's HTTP API and `e2e/auth.spec.ts` follows the link.
- **UAT (and prod when it exists):** Supabase's **built-in mailer** sends the mail, but it cannot carry
  the branded template. Supabase's changelog (3 June 2026) says new free-tier projects on the default
  email provider cannot modify their auth email templates; the built-in mail uses Supabase's own
  template as is. Existing free projects created before that date keep their templates, and so may a
  project on a paid plan (not checked here). Custom SMTP lifts the restriction for free projects too.
- **Current state on UAT:** **Confirm email** is on. Sign-up needs the link, and the email arrives with
  Supabase's default subject and body, not ours. The earlier "no external SMTP" choice is withdrawn for
  this reason.
- **Decision pending:** whether the branded subject and body are needed on UAT before the sender TODO
  is done. The options are to wait for custom SMTP or to accept the default email for now.
- **Planned (TODO):** custom SMTP through the Hostinger mail server, once the main landing page (hosting
  and email on Hostinger) is done. It is a dashboard setting (Authentication, SMTP Settings), not a
  third-party integration. To verify first: Hostinger's SMTP host and ports, sending limits, and the
  domain's SPF, DKIM and DMARC records. Plan: `.claude/plans/T3C-F51-Email-Confirmation-Flow.md`, TODO
  section.
- Once custom SMTP is set up: update this file and [deployment](../deployment.md) to name the sender.

## Known limits

- The built-in mailer is meant for light use: a low hourly cap, a Supabase sender address (the email may
  land in spam), and it may deliver only to members of the Supabase organisation.
- The Users page shows no email address and no "confirmed" state.
- The email journey e2e test runs against the local stack only. UAT has no Mailpit, and signing up there
  would send real email.
- Email clients differ: the template is checked in Mailpit only, not in Gmail, Outlook or on a phone.
