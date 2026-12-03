# 0017 Password reset

- Ticket: T3C-F52
- Plan: `.claude/plans/T3C-F52-Forgot-Password-Flow.md`
- Date: 2026-12-03
- Status: implemented (local). UAT is switched on by hand, see [deployment](../deployment.md). Prod is not built.
- Builds on: [0016 Email confirmation](0016-Email-Confirmation.md), [0001 Role-based access](0001-Role-Based-Access.md), [0010 Branding](0010-Branding.md)

## Summary

Anyone can reset a forgotten password by email. The email carries The Tidy Team branding. Resetting a
password never gives a role.

## How it works

- `/forgot-password` (Refine `AuthPage`) calls `authProvider.forgotPassword`, which calls
  `supabase.auth.resetPasswordForEmail` with `redirectTo = <origin>/update-password`. The message is the
  same whether or not the address has an account.
- The reset link in the email signs the person in and lands on `/update-password`, which calls
  `authProvider.updatePassword` (`supabase.auth.updateUser({ password })`).
- `/update-password` is outside the signed-out route group on purpose: that group redirects signed-in
  users away, and the reset link signs the person in.
- Auth only redirects to URLs in its allow list. `<site address>/update-password` must be in the Redirect
  URLs, or the reset link lands on the home page and the person cannot set a password. Locally it is in
  `supabase/config.jsonc` (`auth.additional_redirect_urls`); on UAT it is set in the dashboard.
- A person without a role who resets their password is signed in and sees "Your account has no access
  yet", as after confirming their email ([0016](0016-Email-Confirmation.md)).

## The branded email

- `supabase/templates/recovery.html`, with the subject in `supabase/config.jsonc`
  (`auth.email.template.recovery`). Same look and constraints as the confirmation email (see 0016): table
  layout, inline CSS, brand colours, no images, no web fonts.
- `{{ .ConfirmationURL }}` and `{{ .Email }}` are Supabase variables; do not remove them.
  `src/shared/brand/emailTemplates.test.ts` guards the link, the brand colours and the closing line.
- On a hosted project the template is **not** pushed: paste the subject and HTML into the dashboard
  (Authentication, Email Templates, Reset password) whenever the file changes.
- The same limit as the confirmation email applies: on UAT, while the built-in sender is in use, Supabase
  ignores custom templates for free-tier projects created on or after 3 June 2026. The dashboard template
  takes effect only once custom SMTP is set up ([0016](0016-Email-Confirmation.md), "Who sends the email").

## Who sends the email

Same as [0016](0016-Email-Confirmation.md): Mailpit locally, Supabase's built-in mailer on UAT, no
external SMTP provider. The email journey e2e test (`e2e/auth.spec.ts`) covers sign-up, confirmation and
reset against the local stack only.

## Known limits

- Same mailer limits as 0016 (hourly cap, spam folder, organisation members only).
- There is no "change password while signed in" page and no resend button.
- The reset link lasts the Supabase default (one hour) and works once.
