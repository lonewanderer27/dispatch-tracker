// The local mail catcher. `supabase start` runs Mailpit; its web page and HTTP API share one port.
const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324'

interface MessageSummary {
  ID: string
  Subject: string
}

interface Message {
  HTML: string
}

export interface AuthEmail {
  subject: string
  html: string
  // The link in the email that points at the auth server (confirmation or password reset).
  link: string
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

// Waits for an email to `to` whose subject contains `subject` (case-insensitive) and carries an auth
// link, then returns it. Throws when no such email arrives in time. Use a unique address per test so
// old mail never matches.
export async function waitForAuthEmail(
  to: string,
  subject: string,
  timeoutMs = 15_000,
): Promise<AuthEmail> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
    )
    if (search.ok) {
      const { messages } = (await search.json()) as { messages: MessageSummary[] }
      const match = messages.find((m) => m.Subject.toLowerCase().includes(subject.toLowerCase()))
      if (match) {
        const res = await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`)
        const { HTML: html } = (await res.json()) as Message
        const link = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(html)?.[1]
        if (link) return { subject: match.Subject, html, link: link.replaceAll('&amp;', '&') }
      }
    }
    await sleep(500)
  }
  throw new Error(
    `No "${subject}" email with an auth link arrived for ${to} within ${String(timeoutMs)} ms`,
  )
}
