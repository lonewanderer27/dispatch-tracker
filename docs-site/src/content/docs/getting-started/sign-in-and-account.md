---
title: Sign in & Account Setup
description: Registering an account, confirming your email, handling the no-role screen, and resetting passwords.
sidebar:
  order: 1
---

## Creating a new account

1. Open the app and click **Sign up** (or go to `/register`).
2. Enter your **Email** and **Password**, then submit.
3. **Confirm your email:** Check your inbox for the confirmation email and click the confirmation link before trying to sign in.

:::note[New accounts start with no access]
After confirming your email and signing in for the first time, you will see:

> **Your account has no access yet**  
> Ask an administrator to give you a role, then reload this page.

A **Super Admin** must assign you a role on the [Users](/administration/user-management/) page before any sidebar pages or data appear.
:::

## Signing in and signing out

- **Sign in:** Go to `/login`, enter your **Email** and **Password**, and click **Sign in**.
- **Sign out:** Click **Logout** at the bottom of the left sidebar (or **Sign out** on the no-access notice).

![Sign in screen](../../../assets/screenshots/02-login.png)

## Resetting a forgotten password

1. On the sign-in screen, click **Forgot password?** (or go to `/forgot-password`).
2. Enter your account **Email** and submit to receive a reset email.
3. Open the reset link in your email. It opens `/update-password`.
4. Enter your new password and save. You can then sign in normally.

![Forgot password screen](../../../assets/screenshots/03-forgot-password.png)
