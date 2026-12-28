---
title: Profile & Preferences
description: Setting your preferred display time zone and light/dark theme.
sidebar:
  order: 3
---

Your personal preferences are saved to your account so they follow you across browsers and devices.

## Opening your Profile

Click your avatar (`🦊`) and name in the top-right header bar to open **Profile** (`/profile`).

![Profile display preferences](../../../assets/screenshots/05-profile-preferences.png)

## Account overview

The summary card at the top of **Profile** displays your avatar, nickname, email, assigned **Role** and **Company** (managed by a Super Admin on **Users**), and read-only **Created** and **Last Updated** timestamps formatted in your preferred time zone.

## Basic information

Under **Basic information**, you can update your account details:

- **Email:** Update your email address. Supabase sends confirmation links to verify the change before your sign-in email updates.
- **Nickname:** Set the display name shown in the top-right header and on the **Users** list.
- **Company:** Super Admins can also update their own assigned company here.

## Change password

Under **Change password**, enter your **Current password**, a **New password** (at least 8 characters), and **Confirm new password**, then click **Update password**.

## Time zone (`Show times in`)

All cleaning job schedules, date-range filters, and feedback timestamps are displayed in the time zone chosen here.

- **Pick manually:** Open the **Show times in** dropdown and type a city or region (for example `America/Edmonton` or `America/Toronto`).
- **Match your computer:** Click **Use my device time zone** to switch immediately to your browser's current time zone.

:::tip[Verify your time zone before scheduling]
The **Cleaning Jobs** pagination footer displays `Times in <your time zone>`, and the **Date and time** picker when creating or editing a job shows `Times are in <your time zone>.`
:::

## Theme (`Auto`, `Light`, `Dark`)

Under **Display preferences**, choose one of three options:

- **Auto:** Follows your operating system or browser light/dark setting automatically.
- **Light:** Uses The Tidy Team light theme.
- **Dark:** Uses the high-contrast dark theme.

![Dark mode on Profile page](../../../assets/screenshots/06-dark-mode.png)
