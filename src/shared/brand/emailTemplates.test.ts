/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vitest runs from the repo root (pnpm test:all), so the path is taken from the working directory.
const TEMPLATES = resolve(process.cwd(), 'supabase/templates')

function template(name: string) {
  return readFileSync(resolve(TEMPLATES, name), 'utf8')
}

// The auth emails are hand-written HTML (email clients cannot use our CSS or fonts). The Supabase
// variables inside them are what make them work, so a careless edit must fail here.
describe('confirmation email', () => {
  const html = template('confirmation.html')

  it('has the confirmation link on the button', () => {
    expect(html).toContain('href="{{ .ConfirmationURL }}"')
  })

  it('uses the brand colours: berry, cocoa and the near-white ground', () => {
    expect(html).toContain('#b61f47')
    expect(html).toContain('#3e2318')
    expect(html).toContain('#f7f7f7')
  })

  it('carries the brand name and says an administrator gives access', () => {
    expect(html).toContain('The Tidy Team')
    expect(html).toContain('an administrator still has to give your account access')
  })

  it('loads nothing from the network', () => {
    expect(html).not.toMatch(/<img|<script|<link|@import|url\(/i)
  })
})

describe('password reset email', () => {
  const html = template('recovery.html')

  it('has the reset link on the button', () => {
    expect(html).toContain('href="{{ .ConfirmationURL }}"')
  })

  it('uses the brand colours: berry, cocoa and the near-white ground', () => {
    expect(html).toContain('#b61f47')
    expect(html).toContain('#3e2318')
    expect(html).toContain('#f7f7f7')
  })

  it('carries the brand name and says the password stays the same if ignored', () => {
    expect(html).toContain('The Tidy Team')
    expect(html).toContain('Your password stays the')
  })

  it('loads nothing from the network', () => {
    expect(html).not.toMatch(/<img|<script|<link|@import|url\(/i)
  })
})
