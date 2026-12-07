# T3C-F35 Show the contact's Messenger and WhatsApp, and move Property and Pets under Job details

> **Status: IMPLEMENTED on branch `feat/T3C-F35-Add-New-Contact-Fields` (2026-12-07), not committed.** Steps 0 to 7 done; `pnpm test:all` exit 0 (Vitest 106 files / 492 tests; Playwright 18 passed, 8 skipped). Manual browser check of the acceptance criteria not yet done. See **Implementation record** at the end for deviations from the plan text.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Depends on:** `T3C-B34-New-Contact-Fields.md` (the `messenger_link` and `whatsapp` columns, and nullable `last_name` and `contact_no`) must be merged and `src/types/database.types.ts` regenerated first. Step 0 checks this.

## User story

As a dispatcher, I want to see a contact's Messenger link and WhatsApp number with the client, and to find the property and pets under Job details, so that I can reach the contact on the channel they use and see the job's property and pets in one place.

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-F35 | Frontend | Add New Contact Fields; Display New Contact Fields | Medium | Not Started | T3C-B34 | 5 |

**Sub-features (this story also covers the former T3C-F36):**

- **Add New Contact Fields:** show Messenger and WhatsApp on the job forms and show page, add the two inputs to the contact forms, and move Property (with its map preview) and Pets under Job details.
- **Display New Contact Fields:** show Messenger and WhatsApp as new columns in the Contacts list, in this order: Name, Contact number, Messenger, WhatsApp (then the existing Client and Actions).

## Why

- B34 added `messenger_link` and `whatsapp` to `contacts` and made `last_name` and `contact_no` optional, but no screen shows them, and a contact with no last name or number would show as "Ada null" or "Ada undefined".
- On the job forms, Property, its map preview and Pets sit under **Client**. The request is to show them under **Job details**.

## Facts (verified 2026-12-05)

Code layout (all under `src/features/cleaning-jobs/` unless a full path is given):

1. `components/ClientContactPropertyFields.tsx` (400 lines) holds the Client, Contact and Property fields of the **create** form, in three modes: normal; "new contact" or "new property" under an existing client; "new client" (lines 212 to 266: first name, last name, contact number, then a "Property details" heading and `<NewPropertyFields />`). It owns the private helpers `keepFocus`, `ModeHeader` and `addFooter`. The Property select and the "Preview in Google Maps" button are at lines 356 to 397.
2. `pages/CleaningJobCreate.tsx` lines 124 to 135 render the Client section as `<Row><ClientContactPropertyFields .../><JobPetsField /></Row>`, then the "Job details" divider and `<JobDetailFields />`.
3. `pages/CleaningJobEdit.tsx` lines 170 to 208: the Client section holds Company, Client, Contact, Property (a plain `Select`, **no map preview on this screen**) and `<JobPetsField />`; then the "Job details" divider and `<JobDetailFields />`.
4. `components/JobDetailFields.tsx` is its own `Row` (estimated hours, rate, notes). `components/JobPetsField.tsx` is a full-width `Col` meant to sit inside a `Row`; its doc comment says it is "the last item of the Client section".
5. `pages/CleaningJobShow.tsx` renders one `Descriptions` table: Date and time, Status, Company, Client, Contact (`first last (number)`), Property address, Cleaning types, Cleaners, Rate, Est. hours, Pets; then Notes and Feedback headings. `utils/showJobQuery.ts` embeds `'contacts(first_name, last_name, contact_no)'`.
6. `utils/createJobForm.ts` lines 63 to 72: `contactLabel(contact: {first_name: string; last_name: string; contact_no: string})` returns `first last · number`. It is used by `ClientContactPropertyFields` (as the contact select label) and `CleaningJobEdit`. `utils/createJobForm.test.ts` has `describe('contactLabel')` at lines 11 to 23.
7. `hooks/useInfiniteSelect.ts` returns options only (`value` and `label`), not the records. `hooks/useCompanyCleaners.ts` in `src/features/clients/hooks/` shows how this repo reads with `useList` (`const { result, query } = useList<T>({...})`, rows in `result.data`).
8. **Test mocks.** Every create test (`CleaningJobCreate.test.tsx`, `.newClient.test.tsx`, `.cleaners.test.tsx`, `.save.test.tsx`) mocks `@refinedev/core` with `useInfiniteList` and `useList` only (no `useOne`). `CleaningJobEdit.test.tsx` mocks `useOne`, `useList`, `useInvalidate`. `CleaningJobShow.test.tsx` mocks `useOne` only. The new hook below therefore uses **`useList`**, which every create and edit test already mocks; the mocked rows have no matching `id`, so the new fields render nothing in those tests.
9. Tests find fields by label (`getByLabelText('Contact')`, `'Property'`, `'Pets'`, `'Client'`, `'Contact number'`, `'First name'`, `'Last name'`) and the map button by `getByRole('button', { name: /Preview in Google Maps/ })`. Moving fields within the page does not change those labels. `e2e/cleaning-jobs.spec.ts` finds Contact by label and is not affected.
10. `src/features/contacts/`: `pages/ContactCreate.tsx`, `ContactEdit.tsx`, `ContactList.tsx` (`ContactRow = Contact & { clients: { name: string } | null }`), `ContactList.test.tsx`. There is no `utils/` folder yet. `ContactList` renders the name as `` `${record.first_name} ${record.last_name}` `` (line 25).
11. `NewPropertyFields.tsx` (shared by the new-client mode and the new-property mode) already contains its own "Preview in Google Maps" button.
12. `src/types/db.ts` exports `Contact = Tables<'contacts'>`. After B34 it has `last_name: string | null`, `contact_no: string | null`, `messenger_link: string | null`, `whatsapp: string | null`.
13. Scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test` (`vitest run`), `pnpm test:all`.

## Decisions already made (do not reopen)

- **Messenger and WhatsApp on the job forms are read-only** and shown only when the contact has a value. They are plain text, not links. They sit directly under the Contact field, in the same column grid (`FIELD_COL`).
- They are read through a new hook `useContactChannels(contactId)` using `useList` (Fact 8).
- **A "new contact" typed in the job form does not capture Messenger or WhatsApp.** `create_cleaning_job` does not accept them; they are added on the Contacts page.
- **Property and Pets move for both create and edit.** The map preview moves with the Property select on the create form. The edit form has no preview today and **does not get one**.
- **Job details order:** Property (with the preview), Pets, then the existing hours, rate and notes.
- **New-client mode:** its "Property details" heading and `NewPropertyFields` move to Job details too, so the Client section holds only the client's name and the contact number.
- **Show page** becomes three groups with `Typography.Title level={5}` headings: "When and what" (Date and time, Status, Cleaning types), "Client" (Company, Client, Contact, Messenger, WhatsApp) and "Job details" (Property address, Pets, Cleaners, Rate, Est. hours). Notes and Feedback stay below. A missing value shows `-`.
- **Contact display with no last name or no number:** a new `contactName` joins the non-blank name parts; `contactLabel` and a new `contactSummary` use it. No "null" or trailing space.
- **The Contacts forms keep Last name and Contact number required** (UI only; the database allows NULL). The two new inputs are optional, and a blank value is saved as NULL. Form limits: Messenger link 500 characters, WhatsApp 50.
- The old file `ClientContactPropertyFields.tsx` is **deleted**, replaced by `ClientContactFields.tsx`, `JobPropertyFields.tsx` and `ModeParts.tsx`.
- No new `docs/architecture` file (not an architectural change).

**Open questions (do not block):**
1. Should Messenger and WhatsApp become clickable links (`https://m.me/...`, `https://wa.me/...`)? Not now.
2. Should the edit form also get the map preview? Not now.
3. Should the Contacts forms make Last name and Contact number optional, and should the job form's "New contact" accept them blank? Needs a backend change to the create-job function first; a later story.

## Out of scope

- Changing `create_cleaning_job` or `update_cleaning_job`.
- Capturing Messenger or WhatsApp in the "New contact" or "New client" form of the job screen.
- Clickable links, format validation of the Messenger link or WhatsApp number.
- Making Last name or Contact number optional in any form.
- Messenger and WhatsApp columns or filters on the cleaning job list.
- A map preview on the edit form.
- Seeds and e2e specs.

## Steps

### Step 0: Baseline

Gate:

```bash
git checkout -b feat/T3C-F35-Add-New-Contact-Fields && grep -c '"messenger_link"' src/types/database.types.ts && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs src/features/contacts
```

Expect: the grep prints `3` or more (the new column is in the generated types: Row, Insert, Update). `typecheck` passes, **or** fails only with errors saying `last_name` or `contact_no` of type `string | null` is not assignable to `string` in code that calls `contactLabel` (Step 1 fixes those). Vitest passes. Any other failure, or a grep count of `0` (B34 not applied): **stop and report**.

### Step 1: Contact name helpers (handles a missing last name or number)

**1a.** Edit `src/features/cleaning-jobs/utils/createJobForm.ts`. Find (the whole function and its comment):

```ts
/** A contact's name and phone number as shown in a select. The number is skipped when blank. */
export function contactLabel(contact: {
  first_name: string
  last_name: string
  contact_no: string
}): string {
  const name = `${contact.first_name} ${contact.last_name}`
  const phone = contact.contact_no.trim()
  return phone === '' ? name : `${name} · ${phone}`
}
```

Replace with:

```ts
/** A contact's name: the first and last name, skipping a missing or blank part. */
export function contactName(contact: { first_name: string; last_name: string | null }): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .map((part) => part.trim())
    .join(' ')
}

/** A contact's name and phone number as shown in a select. The number is skipped when blank or missing. */
export function contactLabel(contact: {
  first_name: string
  last_name: string | null
  contact_no: string | null
}): string {
  const name = contactName(contact)
  const phone = contact.contact_no?.trim() ?? ''
  return phone === '' ? name : `${name} · ${phone}`
}

/** A contact's name with the number in brackets, as shown on the job screen. Skips a missing number. */
export function contactSummary(contact: {
  first_name: string
  last_name: string | null
  contact_no: string | null
}): string {
  const name = contactName(contact)
  const phone = contact.contact_no?.trim() ?? ''
  return phone === '' ? name : `${name} (${phone})`
}
```

**1b.** Edit `src/features/cleaning-jobs/utils/createJobForm.test.ts`. Find:

```ts
import {
  contactLabel,
  dependentFieldsToClear,
```

Replace with:

```ts
import {
  contactLabel,
  contactName,
  contactSummary,
  dependentFieldsToClear,
```

Then find:

```ts
    expect(contactLabel({ first_name: 'Xavier', last_name: 'Ashby', contact_no: ' ' })).toBe(
      'Xavier Ashby',
    )
  })
})
```

Replace with:

```ts
    expect(contactLabel({ first_name: 'Xavier', last_name: 'Ashby', contact_no: ' ' })).toBe(
      'Xavier Ashby',
    )
  })

  it('shows only the first name and the number when there is no last name', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: null, contact_no: '780-555-0100' })).toBe(
      'Xavier · 780-555-0100',
    )
  })

  it('shows only the first name when the last name and number are missing', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: null, contact_no: null })).toBe('Xavier')
  })
})

describe('contactName', () => {
  it('joins the first and last name', () => {
    expect(contactName({ first_name: 'Xavier', last_name: 'Ashby' })).toBe('Xavier Ashby')
  })

  it('skips a missing or blank last name', () => {
    expect(contactName({ first_name: 'Xavier', last_name: null })).toBe('Xavier')
    expect(contactName({ first_name: 'Xavier', last_name: '  ' })).toBe('Xavier')
  })
})

describe('contactSummary', () => {
  it('puts the number in brackets', () => {
    expect(
      contactSummary({ first_name: 'Ada', last_name: 'Lovelace', contact_no: '555-0100' }),
    ).toBe('Ada Lovelace (555-0100)')
  })

  it('shows only the name when the number is missing or blank', () => {
    expect(contactSummary({ first_name: 'Ada', last_name: null, contact_no: null })).toBe('Ada')
    expect(contactSummary({ first_name: 'Ada', last_name: 'Lovelace', contact_no: ' ' })).toBe(
      'Ada Lovelace',
    )
  })
})
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/utils/createJobForm.ts src/features/cleaning-jobs/utils/createJobForm.test.ts && pnpm exec vitest run src/features/cleaning-jobs/utils/createJobForm.test.ts && pnpm typecheck
```

Expect: prettier lists both files; vitest passes; typecheck passes with no errors.

### Step 2: The contact's channels (hook and read-only fields)

**2a.** Create `src/features/cleaning-jobs/hooks/useContactChannels.ts`:

```ts
import { useList } from '@refinedev/core'
import type { Contact } from '@/types/db'

/** The contact's ways to be reached besides the phone number. Either can be missing. */
export type ContactChannels = Pick<Contact, 'messenger_link' | 'whatsapp'>

/**
 * The Messenger link and WhatsApp number of one contact. Loads nothing until a contact is chosen,
 * and returns undefined until the row has loaded.
 */
export function useContactChannels(contactId: string | undefined): ContactChannels | undefined {
  const { result } = useList<Contact>({
    resource: 'contacts',
    pagination: { mode: 'off' },
    filters: contactId ? [{ field: 'id', operator: 'eq', value: contactId }] : [],
    meta: { select: 'id, messenger_link, whatsapp' },
    queryOptions: { enabled: Boolean(contactId) },
  })
  if (!contactId) return undefined
  return result.data.find((row) => row.id === contactId)
}
```

**2b.** Create `src/features/cleaning-jobs/hooks/useContactChannels.test.ts`:

```ts
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useContactChannels } from '@/features/cleaning-jobs/hooks/useContactChannels'

const useList = vi.fn()

vi.mock('@refinedev/core', () => ({
  useList: (args: unknown) => useList(args) as unknown,
}))

beforeEach(() => {
  useList.mockReset()
  useList.mockReturnValue({ result: { data: [] } })
})

describe('useContactChannels', () => {
  it('loads nothing and returns undefined until a contact is chosen', () => {
    const { result } = renderHook(() => useContactChannels(undefined))
    expect(result.current).toBeUndefined()
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [], queryOptions: { enabled: false } }),
    )
  })

  it('asks for the chosen contact only', () => {
    renderHook(() => useContactChannels('k1'))
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'contacts',
        filters: [{ field: 'id', operator: 'eq', value: 'k1' }],
        queryOptions: { enabled: true },
      }),
    )
  })

  it('returns the channels of the matching contact', () => {
    useList.mockReturnValue({
      result: {
        data: [{ id: 'k1', messenger_link: 'https://m.me/ada', whatsapp: '+61 400 000 000' }],
      },
    })
    const { result } = renderHook(() => useContactChannels('k1'))
    expect(result.current).toEqual({
      id: 'k1',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
  })

  it('returns undefined when no loaded row is the chosen contact', () => {
    useList.mockReturnValue({ result: { data: [{ id: 'other', messenger_link: 'x', whatsapp: 'y' }] } })
    const { result } = renderHook(() => useContactChannels('k1'))
    expect(result.current).toBeUndefined()
  })
})
```

**2c.** Create `src/features/cleaning-jobs/components/ContactChannelFields.tsx`:

```tsx
import { Col, Form, Input } from 'antd'
import { useContactChannels } from '@/features/cleaning-jobs/hooks/useContactChannels'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'

/**
 * The chosen contact's Messenger link and WhatsApp number, read-only, one column each. A field with
 * no value is left out, so a contact with neither shows nothing. Goes inside a `Row`, under the
 * Contact field. They are edited on the Contacts page.
 */
export function ContactChannelFields({ contactId }: { contactId: string | undefined }) {
  const channels = useContactChannels(contactId)
  const messenger = channels?.messenger_link?.trim() ?? ''
  const whatsApp = channels?.whatsapp?.trim() ?? ''
  return (
    <>
      {messenger === '' ? null : (
        <Col {...FIELD_COL}>
          <Form.Item label="Messenger" htmlFor="contact-messenger">
            <Input id="contact-messenger" value={messenger} readOnly />
          </Form.Item>
        </Col>
      )}
      {whatsApp === '' ? null : (
        <Col {...FIELD_COL}>
          <Form.Item label="WhatsApp" htmlFor="contact-whatsapp">
            <Input id="contact-whatsapp" value={whatsApp} readOnly />
          </Form.Item>
        </Col>
      )}
    </>
  )
}
```

**2d.** Create `src/features/cleaning-jobs/components/ContactChannelFields.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { Form, Row } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'

const useContactChannels = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useContactChannels', () => ({
  useContactChannels: (id: unknown) => useContactChannels(id) as unknown,
}))

function renderFields() {
  return render(
    <Form>
      <Row>
        <ContactChannelFields contactId="k1" />
      </Row>
    </Form>,
  )
}

beforeEach(() => {
  useContactChannels.mockReset()
})

describe('ContactChannelFields', () => {
  it('shows the Messenger link and the WhatsApp number, read-only', () => {
    useContactChannels.mockReturnValue({
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
    renderFields()
    expect(screen.getByLabelText('Messenger')).toHaveValue('https://m.me/ada')
    expect(screen.getByLabelText('Messenger')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('WhatsApp')).toHaveValue('+61 400 000 000')
  })

  it('leaves out the field a contact does not have', () => {
    useContactChannels.mockReturnValue({ messenger_link: null, whatsapp: '+61 400 000 000' })
    renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument()
  })

  it('shows nothing for a blank value, or before the contact has loaded', () => {
    useContactChannels.mockReturnValue({ messenger_link: '  ', whatsapp: null })
    const { unmount } = renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('WhatsApp')).not.toBeInTheDocument()
    unmount()

    useContactChannels.mockReturnValue(undefined)
    renderFields()
    expect(screen.queryByLabelText('Messenger')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('WhatsApp')).not.toBeInTheDocument()
  })
})
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/hooks/useContactChannels.ts src/features/cleaning-jobs/hooks/useContactChannels.test.ts src/features/cleaning-jobs/components/ContactChannelFields.tsx src/features/cleaning-jobs/components/ContactChannelFields.test.tsx && pnpm exec vitest run src/features/cleaning-jobs/hooks/useContactChannels.test.ts src/features/cleaning-jobs/components/ContactChannelFields.test.tsx && pnpm exec eslint src/features/cleaning-jobs/hooks src/features/cleaning-jobs/components/ContactChannelFields.tsx src/features/cleaning-jobs/components/ContactChannelFields.test.tsx
```

Expect: both test files pass (4 and 3 tests); eslint prints nothing.

### Step 3: Split the create-form fields and move Property and Pets under Job details

**3a.** Create `src/features/cleaning-jobs/components/ModeParts.tsx` (the two helpers that `ClientContactPropertyFields` kept private, now shared by the client and property fields):

```tsx
import { PlusOutlined, SwapOutlined } from '@ant-design/icons'
import { Button, Col, Divider, Flex, Typography } from 'antd'
import type { MouseEvent, ReactNode } from 'react'

// A mouse press on a button inside a dropdown would move focus out of the search box and close the
// Select before the click lands. Stopping the press keeps focus where it is.
function keepFocus(event: MouseEvent<HTMLElement>) {
  event.preventDefault()
}

/** The heading of a section that is in a typed-in mode, with a button to pick an existing record. */
export function ModeHeader({
  title,
  description,
  actionLabel,
  onAction,
  top,
}: {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
  /** The top-level section (new client) gets a larger title and a divider below. */
  top?: boolean
}) {
  return (
    <Col span={24}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Flex vertical gap={2} style={{ minWidth: 0 }}>
          {/* A real heading, so a screen reader can jump between the sections. */}
          <Typography.Title level={5} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          <Typography.Text type="secondary">{description}</Typography.Text>
        </Flex>
        <Button size="small" icon={<SwapOutlined />} onClick={onAction}>
          {actionLabel}
        </Button>
      </Flex>
      {top ? <Divider style={{ margin: '12px 0 4px' }} /> : null}
    </Col>
  )
}

/** A dropdown footer with one "add new" button under the list. */
export function addFooter(label: string, onAdd: () => void) {
  return (menu: ReactNode) => (
    <>
      {menu}
      <Divider style={{ margin: '4px 0' }} />
      <Button type="link" icon={<PlusOutlined />} onMouseDown={keepFocus} onClick={onAdd}>
        {label}
      </Button>
    </>
  )
}
```

**3b.** Create `src/features/cleaning-jobs/components/ClientContactFields.tsx` (what remains of `ClientContactPropertyFields` once Property is taken out, with the new contact fields wired in):

```tsx
import type { CrudFilters } from '@refinedev/core'
import { Col, Form, Input, Select, type FormInstance } from 'antd'
import { useState } from 'react'
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'
import { addFooter, ModeHeader } from '@/features/cleaning-jobs/components/ModeParts'
import { useInfiniteSelect } from '@/features/cleaning-jobs/hooks/useInfiniteSelect'
import {
  contactLabel,
  FIELD_COL,
  splitClientSearch,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import type { Client, Contact } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
  /** The chosen company. When set, only that company's clients are listed. */
  companyId: string | undefined
}

function clientLabel(client: Client): string {
  return client.name
}

function clientSearch(text: string): CrudFilters {
  return text ? [{ field: 'name', operator: 'contains', value: text }] : []
}

// The label is built from two columns, so Refine has no single field to search. Match either name.
function contactSearch(text: string): CrudFilters {
  return text
    ? [
        {
          operator: 'or',
          value: [
            { field: 'first_name', operator: 'contains', value: text },
            { field: 'last_name', operator: 'contains', value: text },
          ],
        },
      ]
    : []
}

/**
 * Client and Contact (Property is in `JobPropertyFields`, under Job details).
 *
 * Existing client: Contact is disabled until a client is chosen, and then lists only that client's
 * contacts. The dropdown has a "New contact" item to type one in. Once a contact is chosen, its
 * Messenger link and WhatsApp number show under it, read-only.
 *
 * New client: when the Client search finds nothing it offers "Enroll new client". That switches to
 * new-client mode (`new_client` is set): Client becomes the first and last name, and Contact becomes
 * a contact number.
 *
 * New contact under an existing client: set when `new_contact` is set (and not in new-client mode).
 * It is read with preserve, so it stays visible while the fields mount.
 */
export function ClientContactFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const contactId = Form.useWatch('contact_id', form)
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newContact = Form.useWatch('new_contact', { form, preserve: true })
  const isNewClient = newClient !== undefined
  const isNewContact = !isNewClient && newContact !== undefined
  // What is typed in the Client search, so "not found" can offer to enroll it.
  const [clientSearchText, setClientSearchText] = useState('')
  const searchedName = clientSearchText.trim()

  const { selectProps: clientSelectProps } = useInfiniteSelect<Client>({
    resource: 'clients',
    permanentFilters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    sorters: [{ field: 'name', order: 'asc' }],
    label: clientLabel,
    searchFilters: clientSearch,
    selectedId: clientId,
    enabled: true,
  })
  const { selectProps: contactSelectProps } = useInfiniteSelect<Contact>({
    resource: 'contacts',
    permanentFilters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    sorters: [{ field: 'last_name', order: 'asc' }],
    label: contactLabel,
    searchFilters: contactSearch,
    selectedId: contactId,
    enabled: Boolean(clientId),
  })

  const enroll = () => {
    // setFieldsValue does not call onValuesChange, so the typed name is not cleared again.
    form.setFieldsValue({
      new_client: splitClientSearch(searchedName),
      new_contact: undefined,
      new_property: undefined,
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
    })
    setClientSearchText('')
    clientSelectProps.onSearch('')
  }

  const leaveNewClient = () => {
    form.setFieldsValue({ new_client: undefined, new_contact: undefined, new_property: undefined })
  }

  // The new contact is prefilled with the chosen client's name, split the same way as enroll. The
  // seed is an object even when the name is unknown, so setFieldsValue's deep merge keeps the mode on.
  const chosenClient = clientSelectProps.options.find((option) => option.value === clientId)
  const clientName = typeof chosenClient?.label === 'string' ? chosenClient.label : ''
  const startNewContact = () => {
    form.setFieldsValue({
      contact_id: undefined,
      new_contact: splitClientSearch(clientName),
    })
  }
  const pickExistingContact = () => {
    form.setFieldsValue({ new_contact: undefined })
  }

  if (isNewClient) {
    return (
      <>
        <ModeHeader
          top
          title="New client"
          description="No client matched that name. Enter their details below."
          actionLabel="Use an existing client"
          onAction={leaveNewClient}
        />
        <Col {...FIELD_COL}>
          <Form.Item
            label="First name"
            name={['new_client', 'first_name']}
            rules={[
              { required: true, whitespace: true, message: 'First name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Last name"
            name={['new_client', 'last_name']}
            rules={[
              { required: true, whitespace: true, message: 'Last name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
        <Col {...FIELD_COL}>
          <Form.Item
            label="Contact number"
            name={['new_contact', 'contact_no']}
            rules={[
              { required: true, whitespace: true, message: 'Contact number is required' },
              { max: 50, message: 'Keep it under 50 characters' },
            ]}
          >
            <Input inputMode="tel" />
          </Form.Item>
        </Col>
      </>
    )
  }

  return (
    <>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Client"
          name="client_id"
          rules={[{ required: true, message: 'Choose a client' }]}
        >
          <Select
            {...clientSelectProps}
            allowClear
            placeholder="Search client by name"
            onSearch={(value) => {
              setClientSearchText(value)
              clientSelectProps.onSearch(value)
            }}
            onOpenChange={(open) => {
              if (!open) setClientSearchText('')
              clientSelectProps.onOpenChange(open)
            }}
            popupRender={addFooter('New client', enroll)}
          />
        </Form.Item>
      </Col>

      {isNewContact ? (
        <>
          <ModeHeader
            title="New contact"
            description="Added to the client chosen above."
            actionLabel="Pick an existing contact"
            onAction={pickExistingContact}
          />
          <Col {...FIELD_COL}>
            <Form.Item
              label="First name"
              name={['new_contact', 'first_name']}
              rules={[
                { required: true, whitespace: true, message: 'First name is required' },
                { max: 100, message: 'Keep it under 100 characters' },
              ]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col {...FIELD_COL}>
            <Form.Item
              label="Last name"
              name={['new_contact', 'last_name']}
              rules={[
                { required: true, whitespace: true, message: 'Last name is required' },
                { max: 100, message: 'Keep it under 100 characters' },
              ]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col {...FIELD_COL}>
            <Form.Item
              label="Contact number"
              name={['new_contact', 'contact_no']}
              rules={[
                { required: true, whitespace: true, message: 'Contact number is required' },
                { max: 50, message: 'Keep it under 50 characters' },
              ]}
            >
              <Input inputMode="tel" />
            </Form.Item>
          </Col>
        </>
      ) : (
        <>
          <Col {...FIELD_COL}>
            <Form.Item
              label="Contact"
              name="contact_id"
              rules={[{ required: true, message: 'Choose a contact' }]}
            >
              <Select
                {...contactSelectProps}
                allowClear
                disabled={!clientId}
                placeholder={clientId ? 'Search contact' : 'Choose a client first'}
                popupRender={addFooter('New contact', startNewContact)}
              />
            </Form.Item>
          </Col>
          <ContactChannelFields contactId={contactId} />
        </>
      )}
    </>
  )
}
```

**3c.** Create `src/features/cleaning-jobs/components/JobPropertyFields.tsx` (the Property part of the old file; it goes under Job details):

```tsx
import { EnvironmentOutlined } from '@ant-design/icons'
import type { CrudFilters } from '@refinedev/core'
import { Button, Col, Form, Select, Typography, type FormInstance } from 'antd'
import { NewPropertyFields } from '@/features/cleaning-jobs/components/NewPropertyFields'
import { addFooter, ModeHeader } from '@/features/cleaning-jobs/components/ModeParts'
import { useInfiniteSelect } from '@/features/cleaning-jobs/hooks/useInfiniteSelect'
import {
  FIELD_COL,
  propertyLabel,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'
import type { Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
}

function propertySearch(text: string): CrudFilters {
  return text ? [{ field: 'address_line_1', operator: 'contains', value: text }] : []
}

/**
 * The Property of a job, under Job details. It goes inside a `Row`.
 *
 * Existing client: Property is disabled until a client is chosen, and then lists only that client's
 * properties, with a "New property" item to type one in and a "Preview in Google Maps" button.
 *
 * New client (`new_client` is set): shows the typed-in property details instead.
 *
 * New property under an existing client: set when `new_property` is set. It is read with preserve,
 * so it stays visible while the fields mount.
 */
export function JobPropertyFields({ form }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const propertyId = Form.useWatch('property_id', form)
  const newClient = Form.useWatch('new_client', { form, preserve: true })
  const newProperty = Form.useWatch('new_property', { form, preserve: true })
  const isNewClient = newClient !== undefined
  const isNewProperty = !isNewClient && newProperty !== undefined

  const { selectProps: propertySelectProps } = useInfiniteSelect<Tables<'properties'>>({
    resource: 'properties',
    permanentFilters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    label: propertyLabel,
    searchFilters: propertySearch,
    selectedId: propertyId,
    enabled: Boolean(clientId),
  })

  // The chosen property's label is its address (line 1, line 2, city, province / state). That is
  // what the map link searches for; postal code and country are not in the label.
  const chosenProperty = propertySelectProps.options.find((option) => option.value === propertyId)
  const propertyAddress = typeof chosenProperty?.label === 'string' ? chosenProperty.label : ''
  const propertyMapUrl = googleMapsSearchUrl(propertyAddress)
  const startNewProperty = () => {
    form.setFieldsValue({ property_id: undefined, new_property: { address_line_1: '' } })
  }
  const pickExistingProperty = () => {
    form.setFieldsValue({ new_property: undefined })
  }

  if (isNewClient) {
    return (
      <>
        <Col span={24}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Property details
          </Typography.Title>
        </Col>
        <NewPropertyFields />
      </>
    )
  }

  if (isNewProperty) {
    return (
      <>
        <ModeHeader
          title="New property"
          description="Added to the client chosen above."
          actionLabel="Pick an existing property"
          onAction={pickExistingProperty}
        />
        <NewPropertyFields />
      </>
    )
  }

  return (
    <Col {...FIELD_COL}>
      <Form.Item
        label="Property"
        name="property_id"
        rules={[{ required: true, message: 'Choose a property' }]}
      >
        <Select
          {...propertySelectProps}
          allowClear
          disabled={!clientId}
          placeholder={clientId ? 'Search property' : 'Choose a client first'}
          popupRender={addFooter('New property', startNewProperty)}
        />
      </Form.Item>
      <Button
        icon={<EnvironmentOutlined />}
        disabled={!propertyMapUrl}
        onClick={() => {
          if (propertyMapUrl) window.open(propertyMapUrl, '_blank', 'noopener,noreferrer')
        }}
      >
        Preview in Google Maps
      </Button>
      {/* Visible text, not a tooltip: a disabled button cannot be reached by keyboard. */}
      {propertyMapUrl ? null : (
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
          Choose a property to preview.
        </Typography.Paragraph>
      )}
    </Col>
  )
}
```

**3d.** Delete the old file:

```bash
git rm src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx
```

**3e.** Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`. Three find/replace pairs.

Pair 1. Find:

```tsx
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
```

Replace with:

```tsx
import { ClientContactFields } from '@/features/cleaning-jobs/components/ClientContactFields'
```

Pair 2. Find:

```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
```

Replace with:

```tsx
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobPropertyFields } from '@/features/cleaning-jobs/components/JobPropertyFields'
```

Pair 3. Find:

```tsx
            <Row gutter={[24, 0]}>
              <ClientContactPropertyFields form={form} companyId={companyId} />
              <JobPetsField />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <JobDetailFields />
```

Replace with:

```tsx
            <Row gutter={[24, 0]}>
              <ClientContactFields form={form} companyId={companyId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <Row gutter={[24, 0]}>
              <JobPropertyFields form={form} />
              <JobPetsField />
            </Row>
            <JobDetailFields />
```

**3f.** Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`. Three find/replace pairs.

Pair 1. Find:

```tsx
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
```

Replace with:

```tsx
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
```

Pair 2. Find:

```tsx
  const clientId = job?.client_id
```

Replace with:

```tsx
  const contactId = Form.useWatch('contact_id', form)
  const clientId = job?.client_id
```

Pair 3. Find:

```tsx
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Property"
                  name="property_id"
                  rules={[{ required: true, message: 'Choose the property' }]}
                >
                  <Select {...propertySelectProps} placeholder="Property" />
                </Form.Item>
              </Col>
              <JobPetsField />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <JobDetailFields />
```

Replace with:

```tsx
              <ContactChannelFields contactId={contactId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Property"
                  name="property_id"
                  rules={[{ required: true, message: 'Choose the property' }]}
                >
                  <Select {...propertySelectProps} placeholder="Property" />
                </Form.Item>
              </Col>
              <JobPetsField />
            </Row>
            <JobDetailFields />
```

**3g.** Edit `src/features/cleaning-jobs/components/JobPetsField.tsx`. Find:

```tsx
 * The pets field: the last item of the Client section on both screens. A full-width column, so it
 * goes inside the `Row` of the Client section.
```

Replace with:

```tsx
 * The pets field: in the Job details section on both screens, after Property. A full-width column,
 * so it goes inside a `Row`.
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/components/ModeParts.tsx src/features/cleaning-jobs/components/ClientContactFields.tsx src/features/cleaning-jobs/components/JobPropertyFields.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.tsx src/features/cleaning-jobs/pages/CleaningJobEdit.tsx src/features/cleaning-jobs/components/JobPetsField.tsx && pnpm typecheck && pnpm exec eslint src/features/cleaning-jobs && pnpm exec vitest run src/features/cleaning-jobs
```

Expect: typecheck and eslint print no errors, and **every existing cleaning-jobs test passes unchanged** (they find fields by label, which did not change). If an existing test fails, **stop and report** the test name.

### Step 4: Tests for the new order on the create and edit pages

**4a.** Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`. Find:

```tsx
  it('starts with Contact and Property disabled', () => {
```

Replace with:

```tsx
  it('puts Property, its map preview and Pets under Job details, after Client and Contact', () => {
    render(<CleaningJobCreate />)
    const dividers = document.querySelectorAll('.ant-divider-inner-text')
    const find = (text: string) =>
      [...dividers].find((node) => node.textContent === text) as Element
    const client = find('Client')
    const details = find('Job details')
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(client, screen.getByLabelText('Contact'))).toBe(true)
    expect(follows(screen.getByLabelText('Contact'), details)).toBe(true)
    expect(follows(details, screen.getByLabelText('Property'))).toBe(true)
    expect(
      follows(details, screen.getByRole('button', { name: /Preview in Google Maps/ })),
    ).toBe(true)
    expect(follows(details, screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Property'), screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Pets'), screen.getByLabelText('Estimated hours'))).toBe(
      true,
    )
  })

  it('starts with Contact and Property disabled', () => {
```

**4b.** Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`. Find:

```tsx
  it('keeps Save off until the job and the time zone have loaded', async () => {
```

Replace with:

```tsx
  it('puts Property and Pets under Job details, after Contact', async () => {
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    const dividers = document.querySelectorAll('.ant-divider-inner-text')
    const details = [...dividers].find((node) => node.textContent === 'Job details') as Element
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(screen.getByLabelText('Contact'), details)).toBe(true)
    expect(follows(details, screen.getByLabelText('Property'))).toBe(true)
    expect(follows(screen.getByLabelText('Property'), screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Pets'), screen.getByLabelText('Estimated hours'))).toBe(
      true,
    )
    expect(screen.queryByRole('button', { name: /Preview in Google Maps/ })).not.toBeInTheDocument()
  })

  it('keeps Save off until the job and the time zone have loaded', async () => {
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx
```

Expect: both files pass, including the two new tests. If `compareDocumentPosition` reports `false` for the Edit test because the form is not filled yet, **stop and report**.

### Step 5: The show page

**5a.** Edit `src/features/cleaning-jobs/utils/showJobQuery.ts`. Find:

```ts
  'contacts(first_name, last_name, contact_no)',
```

Replace with:

```ts
  'contacts(first_name, last_name, contact_no, messenger_link, whatsapp)',
```

**5b.** Replace the whole of `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` with:

```tsx
import { EditButton, Show } from '@refinedev/antd'
import { useOne } from '@refinedev/core'
import { Descriptions, List, Rate, Space, Typography } from 'antd'
import { useParams } from 'react-router'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactSummary } from '@/features/cleaning-jobs/utils/createJobForm'
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** A cleaning job as loaded for the show screen (see SHOW_JOB_SELECT). */
type ShowJobRow = Omit<EditJobRow, 'cleaning_job_cleaning_types'> & {
  contacts: {
    first_name: string
    last_name: string | null
    contact_no: string | null
    messenger_link: string | null
    whatsapp: string | null
  } | null
  cleaning_statuses: { name: string; color_motif: string } | null
  cleaning_job_cleaning_types: {
    cleaning_types: { name: string; color_motif: string } | null
  }[]
}

/** The cleaner's name as the database stores it: "first middle last", skipping missing parts. */
function cleanerFullName(cleaner: {
  first_name: string
  middle_name: string | null
  last_name: string
}) {
  return [cleaner.first_name, cleaner.middle_name, cleaner.last_name].filter(Boolean).join(' ')
}

/** A text value, or a dash when it is missing or blank. */
function orDash(value: string | null | undefined): string {
  const text = value?.trim() ?? ''
  return text === '' ? '-' : text
}

/**
 * Every field of one job, read-only, in three groups (when and what, client, job details), with its
 * notes in full and its feedback. Edit is in the header.
 */
export function CleaningJobShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)
  const feedbacks = useClientFeedbacks(id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={<EditButton resource="cleaning_jobs" recordItemId={id} />}
    >
      <Typography.Title level={5}>When and what</Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Date and time">
          {job ? formatSchedule(job.schedule, timeZone) : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Status">
          {job?.cleaning_statuses ? (
            <ColorMotifTag motif={job.cleaning_statuses.color_motif}>
              {job.cleaning_statuses.name}
            </ColorMotifTag>
          ) : (
            '-'
          )}
        </Descriptions.Item>
        <Descriptions.Item label="Cleaning types">
          <Space wrap>
            {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
              row.cleaning_types ? (
                <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                  {row.cleaning_types.name}
                </ColorMotifTag>
              ) : null,
            )}
          </Space>
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Client
      </Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Company">
          {job?.clients?.companies?.name ?? '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Client">{job?.clients?.name ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="Contact">
          {job?.contacts ? contactSummary(job.contacts) : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Messenger">{orDash(job?.contacts?.messenger_link)}</Descriptions.Item>
        <Descriptions.Item label="WhatsApp">{orDash(job?.contacts?.whatsapp)}</Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Job details
      </Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Property address">
          <AddressLink address={address.data} />
        </Descriptions.Item>
        <Descriptions.Item label="Pets">
          <span style={{ whiteSpace: 'pre-wrap' }}>{job?.pets ?? '-'}</span>
        </Descriptions.Item>
        <Descriptions.Item label="Cleaners">
          {job && job.cleaning_job_assignments.length > 0
            ? job.cleaning_job_assignments
                .map((row) => (row.cleaners ? cleanerFullName(row.cleaners) : ''))
                .filter(Boolean)
                .join(', ')
            : 'Unassigned'}
        </Descriptions.Item>
        <Descriptions.Item label="Rate">{job ? CAD.format(job.rate) : '-'}</Descriptions.Item>
        <Descriptions.Item label="Est. hours">{job?.est_hours ?? '-'}</Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Notes
      </Typography.Title>
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>
        {job?.description ?? '-'}
      </Typography.Paragraph>

      <Typography.Title level={5}>Feedback</Typography.Title>
      <List
        loading={feedbacks.isLoading}
        dataSource={feedbacks.data ?? []}
        renderItem={(item) => (
          <List.Item>
            <List.Item.Meta
              title={<Rate disabled value={item.rating} />}
              description={
                <>
                  <div>
                    {item.feedback ?? (
                      <Typography.Text type="secondary">No comment</Typography.Text>
                    )}
                  </div>
                  <Typography.Text type="secondary">
                    {formatSchedule(item.created_at, timeZone)}
                  </Typography.Text>
                </>
              }
            />
          </List.Item>
        )}
      />
    </Show>
  )
}
```

**5c.** Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`. Two pairs.

Pair 1. Find:

```tsx
    contacts: { first_name: 'Ada', last_name: 'Lovelace', contact_no: '555-0100' },
```

Replace with:

```tsx
    contacts: {
      first_name: 'Ada',
      last_name: 'Lovelace',
      contact_no: '555-0100',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    },
```

Pair 2. Find:

```tsx
  it('shows "No comment" for a feedback with no text', () => {
```

Replace with:

```tsx
  it('shows the contact with its Messenger link and WhatsApp number', () => {
    renderShow()
    expect(screen.getByText('Ada Lovelace (555-0100)')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/ada')).toBeInTheDocument()
    expect(screen.getByText('+61 400 000 000')).toBeInTheDocument()
  })

  it('shows a contact with no last name, number, Messenger link or WhatsApp number without "null"', () => {
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        contacts: {
          first_name: 'Ada',
          last_name: null,
          contact_no: null,
          messenger_link: null,
          whatsapp: null,
        },
      },
      query: { isLoading: false },
    })
    renderShow()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.queryByText(/null|undefined/)).not.toBeInTheDocument()
    expect(screen.getByText('Messenger').nextElementSibling).toHaveTextContent('-')
    expect(screen.getByText('WhatsApp').nextElementSibling).toHaveTextContent('-')
  })

  it('groups the property address and pets under Job details, after the Client group', () => {
    renderShow()
    const client = screen.getByRole('heading', { name: 'Client' })
    const details = screen.getByRole('heading', { name: 'Job details' })
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(client, screen.getByText('Messenger'))).toBe(true)
    expect(follows(screen.getByText('WhatsApp'), details)).toBe(true)
    expect(follows(details, screen.getByText('Property address'))).toBe(true)
    expect(follows(details, screen.getByText('Pets'))).toBe(true)
  })

  it('shows "No comment" for a feedback with no text', () => {
```

Gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/utils/showJobQuery.ts src/features/cleaning-jobs/pages/CleaningJobShow.tsx src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx
```

Expect: typecheck passes; all `CleaningJobShow` tests pass (the 4 old and the 3 new). If `nextElementSibling` of the label is not its value cell (antd renders label and content as `th` and `td` in one row), **stop and report**; do not rewrite the assertion.

### Step 6: Contacts pages (create, edit, list)

**6a.** Create `src/features/contacts/utils/contactChannels.ts`:

```ts
/** A text value trimmed, or null when it is missing or blank (so the database stores NULL, not ''). */
function textOrNull(value: string | null | undefined): string | null {
  const text = value?.trim() ?? ''
  return text === '' ? null : text
}

/** The form values with a blank Messenger link or WhatsApp number turned into null. */
export function blankChannelsToNull<
  T extends { messenger_link?: string | null; whatsapp?: string | null },
>(values: T): T {
  return {
    ...values,
    messenger_link: textOrNull(values.messenger_link),
    whatsapp: textOrNull(values.whatsapp),
  }
}
```

**6b.** Create `src/features/contacts/utils/contactChannels.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { blankChannelsToNull } from '@/features/contacts/utils/contactChannels'

describe('blankChannelsToNull', () => {
  it('trims a value and keeps the other fields', () => {
    expect(
      blankChannelsToNull({
        first_name: 'Ada',
        messenger_link: ' https://m.me/ada ',
        whatsapp: ' +61 400 000 000',
      }),
    ).toEqual({
      first_name: 'Ada',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    })
  })

  it('turns a blank, whitespace or missing value into null', () => {
    expect(blankChannelsToNull({ messenger_link: '', whatsapp: '   ' })).toEqual({
      messenger_link: null,
      whatsapp: null,
    })
    expect(blankChannelsToNull({})).toEqual({ messenger_link: null, whatsapp: null })
  })
})
```

**6c.** Edit `src/features/contacts/pages/ContactCreate.tsx`. Three pairs.

Pair 1. Find:

```tsx
import type { Client, TablesInsert } from '@/types/db'
```

Replace with:

```tsx
import { blankChannelsToNull } from '@/features/contacts/utils/contactChannels'
import type { Client, TablesInsert } from '@/types/db'
```

Pair 2. Find:

```tsx
      <Form {...formProps} layout="vertical">
```

Replace with:

```tsx
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: TablesInsert<'contacts'>) =>
          formProps.onFinish?.(blankChannelsToNull(values))
        }
      >
```

Pair 3. Find:

```tsx
          <Input placeholder="As entered, e.g. +61 400 000 000" />
        </Form.Item>
      </Form>
```

Replace with:

```tsx
          <Input placeholder="As entered, e.g. +61 400 000 000" />
        </Form.Item>
        <Form.Item
          label="Messenger link"
          name="messenger_link"
          rules={[{ max: 500, message: 'Keep it under 500 characters' }]}
        >
          <Input placeholder="Optional, e.g. https://m.me/username" />
        </Form.Item>
        <Form.Item
          label="WhatsApp"
          name="whatsapp"
          rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
        >
          <Input inputMode="tel" placeholder="Optional, e.g. +61 400 000 000" />
        </Form.Item>
      </Form>
```

**6d.** Edit `src/features/contacts/pages/ContactEdit.tsx`. Three pairs.

Pair 1. Find:

```tsx
import type { Client, Contact, TablesUpdate } from '@/types/db'
```

Replace with:

```tsx
import { blankChannelsToNull } from '@/features/contacts/utils/contactChannels'
import type { Client, Contact, TablesUpdate } from '@/types/db'
```

Pair 2. Find:

```tsx
      <Form {...formProps} layout="vertical">
```

Replace with:

```tsx
      <Form
        {...formProps}
        layout="vertical"
        onFinish={(values: TablesUpdate<'contacts'>) =>
          formProps.onFinish?.(blankChannelsToNull(values))
        }
      >
```

Pair 3. Find:

```tsx
          <Input />
        </Form.Item>
      </Form>
    </Edit>
```

Replace with:

```tsx
          <Input />
        </Form.Item>
        <Form.Item
          label="Messenger link"
          name="messenger_link"
          rules={[{ max: 500, message: 'Keep it under 500 characters' }]}
        >
          <Input placeholder="Optional, e.g. https://m.me/username" />
        </Form.Item>
        <Form.Item
          label="WhatsApp"
          name="whatsapp"
          rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
        >
          <Input inputMode="tel" placeholder="Optional, e.g. +61 400 000 000" />
        </Form.Item>
      </Form>
    </Edit>
```

**6e.** Edit `src/features/contacts/pages/ContactList.tsx`. Two pairs. (`ContactList` must not import `contactName` from the cleaning-jobs feature: a feature never imports another feature, so it gets its own small helper.)

Pair 1. Find:

```tsx
export function ContactList() {
```

Replace with:

```tsx
/** The first and last name, skipping a missing or blank last name. */
function fullName(contact: { first_name: string; last_name: string | null }): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}

export function ContactList() {
```

Pair 2. Find:

```tsx
          render={(_, record) => `${record.first_name} ${record.last_name}`}
        />
        <Table.Column<ContactRow> dataIndex="contact_no" title="Contact number" />
```

Replace with:

```tsx
          render={(_, record) => fullName(record)}
        />
        <Table.Column<ContactRow> dataIndex="contact_no" title="Contact number" />
        <Table.Column<ContactRow> dataIndex="messenger_link" title="Messenger" />
        <Table.Column<ContactRow> dataIndex="whatsapp" title="WhatsApp" />
```

(`contactName` in cleaning-jobs and `fullName` here do the same job. Moving one copy to `src/shared/` is a later cleanup, not part of this plan.)

Gate:

```bash
pnpm exec prettier --write src/features/contacts && pnpm typecheck && pnpm exec eslint src/features/contacts && pnpm exec vitest run src/features/contacts
```

Expect: typecheck passes; eslint prints nothing; vitest passes, including the 2 new tests in `contactChannels.test.ts`. Do not write a page test for create and edit here (out of scope).

### Step 7: Full gate

Gate:

```bash
pnpm exec prettier --check $(git diff --name-only; git ls-files --others --exclude-standard) 2>&1 | tail -5; pnpm lint && pnpm typecheck && pnpm test && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

Expect: prettier reports only the plan, `package.json` or `deno.lock` files as not formatted (they are not ours; never reformat them); lint, typecheck and both vitest runs pass.

Then:

```bash
pnpm test:all
```

Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass.

Finally, look at the screens in the running app (`pnpm dev`, sign in as an Admin): open Create cleaning job, pick a client, then a contact that has a Messenger link; open Edit on a job; open a job's Show page; open Contacts and create one with a WhatsApp number. Expect: the checks in the acceptance criteria below.

## Acceptance criteria (QA)

1. In the create and edit job forms, picking a contact shows its Messenger link and WhatsApp number under Contact, read-only. Changing or clearing the contact updates or clears them.
2. A contact with neither shows nothing there (no empty label, no "null").
3. The job show page shows Messenger and WhatsApp under Contact, and `-` when empty.
4. **Create Contact:** the form has optional Messenger link and WhatsApp inputs. Saving with them filled stores the values. Saving with them blank stores NULL.
5. **Edit Contact:** the form opens with the contact's saved Messenger link and WhatsApp number filled in. Changing them saves the new values. Clearing one saves NULL, not an empty string. A contact with neither opens with both inputs empty.
6. The contact list columns are, in order: Name, Contact number, Messenger, WhatsApp, Client, Actions. A contact with no Messenger link or WhatsApp number shows an empty cell. Sorting, paging, search and the URL state work as before.
7. In the create and edit forms, Property, and Pets appear under the **Job details** heading, not under Client. On the create form, "Preview in Google Maps" is with Property. Hours, rate and notes follow.
8. The create form's preview stays disabled with the hint "Choose a property to preview." until a property is picked, then opens Google Maps in a new tab.
9. "New property" and "Enroll new client" still work: the new-property fields, and for a new client the "Property details" heading with the address fields and its own preview, now appear under Job details. Saving a job with a new property or a new client still works.
10. Changing the company or client still clears the contact and property.
11. The show page has the groups When and what, Client, Job details (Property address, Pets, Cleaners, Rate, Est. hours), then Notes and Feedback.
12. A contact with no last name or number shows without "null" or a trailing space in the contact select, the show page and the contact list.
13. `pnpm test:all` is green.

## Rollback

Nothing changes in the database. Before the merge: `git checkout main` and delete the branch. After the merge: `git revert` the merge commit, or the commits below in reverse order. Restoring `ClientContactPropertyFields.tsx` needs the commit that deleted it (`git revert` brings it back).

## Conventional commits

Branch: `feat/T3C-F35-Add-New-Contact-Fields` (from `main`, after T3C-B34 is merged). One concern per commit, each leaves the suites green:

1. `feat(web): show a contact name without a missing last name or number`
   - Stage: `src/features/cleaning-jobs/utils/createJobForm.ts`, `src/features/cleaning-jobs/utils/createJobForm.test.ts`
   - Footer: `Refs: T3C-F35`
2. `feat(web): read a contact's Messenger link and WhatsApp number`
   - Stage: `src/features/cleaning-jobs/hooks/useContactChannels.ts`, `src/features/cleaning-jobs/hooks/useContactChannels.test.ts`, `src/features/cleaning-jobs/components/ContactChannelFields.tsx`, `src/features/cleaning-jobs/components/ContactChannelFields.test.tsx`
   - Footer: `Refs: T3C-F35`
3. `refactor(web): move property and pets under job details`
   - Stage: `src/features/cleaning-jobs/components/ModeParts.tsx`, `ClientContactFields.tsx`, `JobPropertyFields.tsx`, `JobPetsField.tsx`, the deleted `ClientContactPropertyFields.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, `CleaningJobEdit.tsx`
   - Footer: `Refs: T3C-F35`
4. `test(web): cover the job details order on create and edit`
   - Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`, `CleaningJobEdit.test.tsx`
   - Footer: `Refs: T3C-F35`
5. `feat(web): group the job show page and show the contact channels`
   - Stage: `src/features/cleaning-jobs/utils/showJobQuery.ts`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`
   - Footer: `Refs: T3C-F35`
6. `feat(web): add Messenger and WhatsApp to contacts`
   - Stage: `src/features/contacts/utils/contactChannels.ts`, `src/features/contacts/utils/contactChannels.test.ts`, `src/features/contacts/pages/ContactCreate.tsx`, `ContactEdit.tsx`, `ContactList.tsx`
   - Footer: `Refs: T3C-F35`
7. `docs(plans): record the new contact fields frontend plan`
   - Stage: `.claude/plans/T3C-F35-Add-New-Contact-Fields.md`
   - Footer: `Refs: T3C-F35`

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Commit 1 may be squashed with commit 2 (a small pair).

PR title: `feat(web): show contact Messenger and WhatsApp, move property under job details`

## Implementation record (2026-12-07)

What was done, and where the code differed from the plan text. The plan above is kept as written.

**Steps**

- **Step 0 (baseline):** passed. Branch created from `main` (B34 already merged, PR #39).
- **Step 1 (contact name helpers):** **revised.** The plan assumed the old `contactLabel` (non-null types). `main` already has the null-safe `contactLabel` from commit `a919137`, so the plan's find block did not match. Applied instead: kept the existing `contactLabel`, extracted `contactName` (first and last name, skipping blank parts), and added `contactSummary` (`Name (number)`). Tests added for `contactName`, `contactSummary` and the null cases of `contactLabel`. Decided with the implementer's owner (option 1).
- **Step 2 (channels):** as written. Hook test 4, component test 3.
- **Step 3 (move Property and Pets):** as written, with one deviation. ESLint `react-refresh/only-export-components` rejected `addFooter` exported from `ModeParts.tsx` next to a component. `addFooter` and its `keepFocus` helper moved to `src/features/cleaning-jobs/utils/addFooter.tsx`. `ModeParts.tsx` exports only `ModeHeader`. `ClientContactFields.tsx` and `JobPropertyFields.tsx` import from both.
- **Step 4 (order tests):** as written. The divider lookup uses a `dividerNamed()` helper that throws when the divider is missing, not `as Element` or `!` (both rejected by lint: `non-nullable-type-assertion-style`, `no-non-null-assertion`). `[...dividers]` replaced by `Array.from(dividers)` (the NodeList spread failed typecheck).
- **Step 5 (show page):** as written, with two fixes.
  - The plan's assertion `screen.getByText('Messenger').nextElementSibling` is `null` in antd bordered `Descriptions` (label and value are in one row). Replaced by `valueOf(label)`, which reads the `td` of the label's `tr`. The plan said to stop and report here; approved by the owner.
  - `CleaningJobShow.test.tsx` gets the `valueOf` helper.
- **Step 6 (Contacts pages):** two deviations.
  - `ContactList.tsx`: the plan's Pair 2 find text (template literal Name render) was not in the file. The file had the B34 version (`filter(part !== null).join(' ')`). Anchored on the actual text. Replacement is the plan's `fullName` helper (also skips blank last names).
  - `ContactCreate.tsx`: the plan's `onFinish={(values: TablesInsert<'contacts'>) => …}` failed typecheck against `formProps.onFinish` (`(values: {}) => void`). Annotation dropped; `ContactEdit.tsx` keeps its annotation and typechecks.
- **Step 7 (full gate):** `pnpm lint` 0 errors (one pre-existing warning in `CleaningJobFilterBar.tsx:106`, not touched), `pnpm typecheck` clean, `pnpm test` and no-env `vitest run` pass, `pnpm test:all` exit 0.

**Not done**

- Manual check of the acceptance criteria in `pnpm dev` (criteria 1 to 12).
- Commits. The plan's 7-commit list has not been run; the branch has uncommitted changes.
- Prettier `--check` flags the plan files in `.claude/plans/` (not ours to reformat; plan says leave them).

**Files**

- New: `src/features/cleaning-jobs/{hooks/useContactChannels.ts (+test), components/ContactChannelFields.tsx (+test), components/ClientContactFields.tsx, components/JobPropertyFields.tsx, components/ModeParts.tsx, utils/addFooter.tsx}`, `src/features/contacts/utils/contactChannels.ts (+test)`.
- Deleted: `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx` (`git rm`, staged).
- Changed: `createJobForm.ts (+test)`, `CleaningJobCreate.tsx (+test)`, `CleaningJobEdit.tsx (+test)`, `CleaningJobShow.tsx (+test)`, `showJobQuery.ts`, `JobPetsField.tsx` (doc comment), `contacts/pages/ContactCreate.tsx`, `ContactEdit.tsx`, `ContactList.tsx`.
