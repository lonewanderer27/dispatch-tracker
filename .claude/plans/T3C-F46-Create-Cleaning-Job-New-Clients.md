# T3C-F46 Create Cleaning Job screen for new clients

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

> **Branching for the Create Cleaning Job tickets: one ticket, one branch, one PR, in order F45 → F46 → F47 → F48.** Each branch is cut from `main` after the previous ticket's PR is merged.
> **This plan REQUIRES two earlier plans to be done first:**
> 1. **T3C-F45** (`.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`): creates the screen this plan extends.
> 2. **T3C-F44** (`.claude/plans/T3C-F44-Property-Address-Maps-Link.md`): creates `src/shared/maps/googleMapsUrl.ts`, used by the "Preview in Google Maps" button.
>
> Step 0 checks both. If either check fails, **stop and report**; do not write the missing files yourself.
> T3C-F47 and T3C-F48 need this plan done before they start.

## Why

Source: ticket T3C-F46, Cleaning Jobs, "Create Screen (New Clients)", High, depends on T3C-F45.

> As operations, I want to enroll a new client (first and last name, saved as both the client and its contact) while creating a cleaning job and check the property's location on a map, so I can confirm the address is correct before saving.

1. When the Client search finds nothing, the dropdown offers **Enroll new client "<typed name>"**.
2. Choosing it puts the form in *new client* mode. The typed text is split at the first space into **First name** and **Last name**.
3. In new-client mode, the Client field becomes a **New client** section that requires a **First name** and a **Last name**. When saving, the client's name is the two joined with a space, and the same two names are the new contact's name. Contact becomes a **Contact details** section with only **Contact number**.
4. In new-client mode, Property becomes a **Property details** section: Property type, Square feet, Address line 1, Address line 2, City, Province / state, Postal code, Country code, Parking instructions.
5. A **Preview in Google Maps** button sits under the address inputs. It is disabled until Address line 1, City, Province / state, Postal code and Country code have values. It opens Google Maps in a new tab and does not submit the form.
6. A **Choose an existing client instead** button leaves new-client mode and discards the new client, contact and property input.

Out of scope: saving (T3C-F48), cleaner selection (T3C-F47), contact email, embedded maps, geocoding.

## Facts (verified 2026-12-01, before T3C-F45 and T3C-F44 were implemented)

Facts 1 to 4 describe what the earlier plans create. Step 0 checks them.

1. T3C-F45 creates `src/features/cleaning-jobs/createJobForm.ts` (and `createJobForm.test.ts`), `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` and `CleaningJobCreate.test.tsx`. The page renders `<ClientContactPropertyFields form={form} companyId={companyId} />`; this plan does not change the page.
2. `ClientContactPropertyFields` (F45) has props `{ form: FormInstance<CleaningJobFormValues>; companyId: string | undefined }`. The form values type is `CleaningJobFormValues` in `createJobForm.ts`. `dependentFieldsToClear(changed)` is called from the page's `onValuesChange` and passed to `form.setFieldsValue`.
3. T3C-F44 creates `src/shared/maps/googleMapsUrl.ts` exporting `googleMapsSearchUrl(address: string | null | undefined): string | null`. It trims, returns `null` for blank, else `https://www.google.com/maps/search/?api=1&query=<encodeURIComponent(address)>`.
4. T3C-F45's page test mocks `@refinedev/antd` (`Create`, `useSelect`), `@refinedev/core` (`useList`) and `usePreferredTimeZone`. Its `useSelect` mock returns `{ selectProps: { options: OPTIONS[resource] ?? [], showSearch: true } }`. This plan's new test reuses that shape.
5. Database (`supabase/migrations/`):
   - `clients (id, company_id, name)`, name not blank. The new client takes the **Company chosen on the form** as its company.
   - `contacts (client_id, first_name, last_name, contact_no)`, all not blank.
   - `properties (client_id, property_type_id, sqft double precision null, address_line_1, address_line_2 null, city, province_state, postal_code, country_code, parking_instructions null)`. `address_line_1`, `city`, `province_state`, `postal_code` are not blank. `country_code` must match `^[A-Z]{2}$`.
   - `property_types (id, name)`, seeded: House, Apartment, Townhouse, Condo, Office (`supabase/seeds/02_reference_data.sql`).
6. `src/shared/ui/Card.tsx` exports a `Card` typed for React 19. Features may import from `src/shared/`.
7. antd `Select` shows its `notFoundContent` when there are no options. A mouse press inside the dropdown does not blur the Select, so a button there receives its click.
8. `@ant-design/icons` is installed (`EnvironmentOutlined` exists).

## Decisions already made (do not reopen)

- New-client mode is on while the form value `new_client` is an object. It is **not** stored anywhere else.
- The new client is entered as **first name and last name** (both required). Saving (T3C-F48) joins them with one space as `clients.name` and uses the same two names as `contacts.first_name` and `contacts.last_name`. So the contact has no name inputs of its own, only `contact_no`.
- Enrolling from the search splits the typed text at the first space: the first word is the first name, the rest is the last name (one word leaves the last name empty, and the required rule then asks for it).
- A **Choose an existing client instead** button (in the New client section) leaves new-client mode and discards `new_client`, `new_contact` and `new_property`.
- Form values added: `new_client { first_name, last_name }`, `new_contact { contact_no }`, `new_property { property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions }`.
- Company stays required and becomes the new client's company. Changing Company keeps the new-client input (only the existing-client picks are cleared).
- Square feet is required and at least 0 (the database allows null, the ticket says required).
- Country code is upper-cased as the user types and must be 2 letters.
- The preview opens `window.open(url, '_blank', 'noopener,noreferrer')`. The URL comes from `googleMapsSearchUrl` (T3C-F44).
- The address text for the preview is built like the database does: parts in the order line 1, line 2, city, province / state, postal code, country code, blank parts skipped, joined with `, `.
- No change to the page file `CleaningJobCreate.tsx`.

**Open question (does not block):** should an existing-client property also get a preview button? Not in this ticket.

## Out of scope

- Saving to the database, cleaner selection, contact email, embedded or interactive maps, geocoding, any migration, e2e tests.

## Steps

### Step 0: check the earlier plans are done

```bash
git switch main
git log main --oneline --grep="Refs: T3C-F45" | wc -l
git switch -c feat/T3C-F46-Create-Cleaning-Job-New-Clients
git branch --show-current
test -f src/features/cleaning-jobs/pages/CleaningJobCreate.tsx && test -f src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx && test -f src/features/cleaning-jobs/createJobForm.ts && echo "F45 ok"
test -f src/shared/maps/googleMapsUrl.ts && echo "F44 ok"
```

**Expect:** the `grep` count is `1` or more (F45 is merged to `main`), the branch is `feat/T3C-F46-Create-Cleaning-Job-New-Clients`, and the output has both `F45 ok` and `F44 ok`. If the count is `0`, F45 is not merged: **stop and report**. If F44 is not on `main`, **stop and report**.

```bash
pnpm vitest run src/features/cleaning-jobs src/shared/maps
```

**Expect:** all files pass, 0 failed.

### Phase 1: form values and helpers

#### Step 1: replace `src/features/cleaning-jobs/createJobForm.ts`

Replace the **whole file** with:

```ts
import type { Dayjs } from 'dayjs'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

/** The client typed in for someone who is not in the system yet. Also the new contact's name. */
export interface NewClientValues {
  first_name?: string
  last_name?: string
}

/** The contact number typed in for a new client. The contact is named after the client. */
export interface NewContactValues {
  contact_no?: string
}

/** The property typed in for a client who is not in the system yet. */
export interface NewPropertyValues {
  property_type_id?: string
  sqft?: number
  address_line_1?: string
  address_line_2?: string
  city?: string
  province_state?: string
  postal_code?: string
  country_code?: string
  parking_instructions?: string
}

/** What the Create Cleaning Job form holds. Every field starts empty. */
export interface CleaningJobFormValues {
  schedule?: Dayjs
  company_id?: string
  cleaning_type_ids?: string[]
  client_id?: string
  contact_id?: string
  property_id?: string
  /** Set only in new-client mode: the first and last name of the client being enrolled. */
  new_client?: NewClientValues
  new_contact?: NewContactValues
  new_property?: NewPropertyValues
  est_hours?: number
  rate?: number
  notes?: string
}

/** A contact's name as shown in a select. */
export function contactLabel(contact: { first_name: string; last_name: string }): string {
  return `${contact.first_name} ${contact.last_name}`
}

/** A property's address as shown in a select. Blank parts are skipped. */
export function propertyLabel(property: {
  address_line_1: string
  address_line_2: string | null
  city: string
  province_state: string
}): string {
  return [property.address_line_1, property.address_line_2, property.city, property.province_state]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(', ')
}

/** The new client's name: first and last name joined with one space. Blank parts are skipped. */
export function newClientFullName(client: NewClientValues | undefined): string {
  return [client?.first_name, client?.last_name]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ')
}

/** Splits what was typed in the Client search at the first space into a first and last name. */
export function splitClientSearch(text: string): NewClientValues {
  const [first = '', ...rest] = text.trim().split(/\s+/)
  return { first_name: first, last_name: rest.join(' ') }
}

/** The typed-in address on one line, in the order the database builds it. Blank parts are skipped. */
export function newPropertyAddress(property: NewPropertyValues | undefined): string {
  if (!property) return ''
  return [
    property.address_line_1,
    property.address_line_2,
    property.city,
    property.province_state,
    property.postal_code,
    property.country_code,
  ]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(', ')
}

/**
 * The Google Maps link for the typed-in property, or null until the address is complete: address
 * line 1, city, province / state, postal code and country code must all have a value.
 */
export function newPropertyMapUrl(property: NewPropertyValues | undefined): string | null {
  const complete = [
    property?.address_line_1,
    property?.city,
    property?.province_state,
    property?.postal_code,
    property?.country_code,
  ].every((part) => (part?.trim() ?? '') !== '')
  return complete ? googleMapsSearchUrl(newPropertyAddress(property)) : null
}

/**
 * The fields that must be emptied when `changed` is edited, so a contact or property never belongs
 * to a different client than the one on screen. Pass the result to `form.setFieldsValue`.
 */
export function dependentFieldsToClear(
  changed: Partial<CleaningJobFormValues>,
): Partial<CleaningJobFormValues> {
  // A new company only invalidates the existing-client picks; typed-in new client details stay.
  if ('company_id' in changed) {
    return { client_id: undefined, contact_id: undefined, property_id: undefined }
  }
  // Picking an existing client leaves new-client mode and drops what was typed for the new client.
  if ('client_id' in changed) {
    return {
      contact_id: undefined,
      property_id: undefined,
      new_client: undefined,
      new_contact: undefined,
      new_property: undefined,
    }
  }
  // Leaving new-client mode (new_client set to undefined) drops the typed-in contact and property.
  if ('new_client' in changed && changed.new_client === undefined) {
    return { new_contact: undefined, new_property: undefined }
  }
  return {}
}
```

#### Step 2: replace `src/features/cleaning-jobs/createJobForm.test.ts`

Replace the **whole file** with:

```ts
import { describe, expect, it } from 'vitest'
import {
  contactLabel,
  dependentFieldsToClear,
  newClientFullName,
  newPropertyAddress,
  newPropertyMapUrl,
  propertyLabel,
  splitClientSearch,
} from '@/features/cleaning-jobs/createJobForm'

describe('contactLabel', () => {
  it('joins first and last name', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: 'Ashby' })).toBe('Xavier Ashby')
  })
})

describe('propertyLabel', () => {
  it('joins the address parts', () => {
    expect(
      propertyLabel({
        address_line_1: '12 Maple Ridge Crescent',
        address_line_2: 'Unit 4',
        city: 'Edmonton',
        province_state: 'AB',
      }),
    ).toBe('12 Maple Ridge Crescent, Unit 4, Edmonton, AB')
  })

  it('skips a missing or blank second line', () => {
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: '  ',
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
  })
})

describe('newClientFullName', () => {
  it('joins first and last name with one space', () => {
    expect(newClientFullName({ first_name: ' Nia ', last_name: 'Fox' })).toBe('Nia Fox')
  })

  it('skips a blank part and handles nothing typed', () => {
    expect(newClientFullName({ first_name: 'Nia', last_name: ' ' })).toBe('Nia')
    expect(newClientFullName(undefined)).toBe('')
  })
})

describe('splitClientSearch', () => {
  it('splits at the first space', () => {
    expect(splitClientSearch('  Nia  Fox Jr ')).toEqual({ first_name: 'Nia', last_name: 'Fox Jr' })
  })

  it('leaves the last name empty for a single word', () => {
    expect(splitClientSearch('Acme')).toEqual({ first_name: 'Acme', last_name: '' })
  })
})

describe('newPropertyAddress', () => {
  it('joins the parts in database order and skips blank ones', () => {
    expect(
      newPropertyAddress({
        address_line_1: '1 Main St',
        address_line_2: ' ',
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
      }),
    ).toBe('1 Main St, Edmonton, AB, T5J 0N3, CA')
  })

  it('is empty when nothing is typed', () => {
    expect(newPropertyAddress(undefined)).toBe('')
    expect(newPropertyAddress({})).toBe('')
  })
})

describe('newPropertyMapUrl', () => {
  const complete = {
    address_line_1: '1 Main St',
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
  }

  it('builds a Google Maps link once the address is complete', () => {
    expect(newPropertyMapUrl(complete)).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('is null while any required address part is missing or blank', () => {
    expect(newPropertyMapUrl(undefined)).toBeNull()
    expect(newPropertyMapUrl({ ...complete, address_line_1: '' })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, city: '  ' })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, province_state: undefined })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, postal_code: undefined })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, country_code: '' })).toBeNull()
  })

  it('does not need the second line', () => {
    expect(newPropertyMapUrl({ ...complete, address_line_2: undefined })).not.toBeNull()
  })
})

describe('dependentFieldsToClear', () => {
  it('clears only the existing-client picks when the company changes', () => {
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' })).sort()).toEqual([
      'client_id',
      'contact_id',
      'property_id',
    ])
  })

  it('clears the contact, property and any new-client input when an existing client is picked', () => {
    expect(Object.keys(dependentFieldsToClear({ client_id: 'c1' })).sort()).toEqual([
      'contact_id',
      'new_client',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('drops the typed-in contact and property when new-client mode is left', () => {
    expect(Object.keys(dependentFieldsToClear({ new_client: undefined })).sort()).toEqual([
      'new_contact',
      'new_property',
    ])
  })

  it('keeps everything while the new client name is being typed', () => {
    expect(dependentFieldsToClear({ new_client: { first_name: 'Acme' } })).toEqual({})
  })

  it('clears nothing for any other field', () => {
    expect(dependentFieldsToClear({ rate: 10 })).toEqual({})
    expect(dependentFieldsToClear({ contact_id: 'k1' })).toEqual({})
  })
})
```

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/createJobForm.test.ts
```

**Expect:** 1 file passed, 17 tests passed.

**Commit 1.**

### Phase 2: the new-client fields

#### Step 3: replace `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`

Replace the **whole file** with:

```tsx
import { useState } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { Button, Form, Input, InputNumber, Select, Tooltip, type FormInstance } from 'antd'
import {
  contactLabel,
  newPropertyMapUrl,
  propertyLabel,
  splitClientSearch,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/createJobForm'
import { Card } from '@/shared/ui/Card'
import type { Client, Contact, Tables } from '@/types/db'

interface Props {
  form: FormInstance<CleaningJobFormValues>
  /** The chosen company. When set, only that company's clients are listed. */
  companyId: string | undefined
}

/**
 * Client, Contact and Property.
 *
 * Existing client: Contact and Property are disabled until a client is chosen, and then list only
 * that client's records.
 *
 * New client: when the Client search finds nothing it offers "Enroll new client". That replaces the
 * Client field with a New client section (first and last name), Contact with a contact number, and
 * Property with typed-in property details. New-client mode is on while the form value `new_client`
 * is an object. T3C-F48 saves the first and last name as both the client's name and the contact's.
 */
export function ClientContactPropertyFields({ form, companyId }: Props) {
  const clientId = Form.useWatch('client_id', form)
  const newClient = Form.useWatch('new_client', form)
  const newProperty = Form.useWatch('new_property', form)
  const isNewClient = newClient !== undefined
  // What the user has typed in the Client search, so the "not found" message can offer to enroll it.
  const [clientSearch, setClientSearch] = useState('')
  const searchedName = clientSearch.trim()

  const { selectProps: clientSelectProps } = useSelect<Client>({
    resource: 'clients',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
  })
  const { selectProps: contactSelectProps } = useSelect<Contact>({
    resource: 'contacts',
    optionLabel: contactLabel,
    optionValue: 'id',
    sorters: [{ field: 'last_name', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    // The label is built from two columns, so Refine has no single field to search. Match either name.
    onSearch: (value) =>
      value
        ? [
            {
              operator: 'or',
              value: [
                { field: 'first_name', operator: 'contains', value },
                { field: 'last_name', operator: 'contains', value },
              ],
            },
          ]
        : [],
  })
  const { selectProps: propertySelectProps } = useSelect<Tables<'properties'>>({
    resource: 'properties',
    optionLabel: propertyLabel,
    optionValue: 'id',
    sorters: [{ field: 'address_line_1', order: 'asc' }],
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    queryOptions: { enabled: Boolean(clientId) },
    onSearch: (value) =>
      value ? [{ field: 'address_line_1', operator: 'contains', value }] : [],
  })
  const { selectProps: propertyTypeSelectProps } = useSelect<Tables<'property_types'>>({
    resource: 'property_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
  })

  const mapUrl = newPropertyMapUrl(newProperty)

  const enroll = () => {
    // setFieldsValue does not call onValuesChange, so the typed names are not cleared again.
    form.setFieldsValue({
      new_client: splitClientSearch(searchedName),
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
    })
    setClientSearch('')
  }

  const leaveNewClient = () => {
    form.setFieldsValue({ new_client: undefined, new_contact: undefined, new_property: undefined })
  }

  return (
    <>
      {isNewClient ? (
        <Card
          size="small"
          title="New client"
          style={{ marginBottom: 24 }}
          extra={
            <Button type="link" onClick={leaveNewClient}>
              Choose an existing client instead
            </Button>
          }
        >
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
          <Form.Item
            label="Last name"
            name={['new_client', 'last_name']}
            extra="The client is saved as the first and last name together, and as its contact."
            rules={[
              { required: true, whitespace: true, message: 'Last name is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
        </Card>
      ) : (
        <Form.Item
          key="existing-client"
          label="Client"
          name="client_id"
          rules={[{ required: true, message: 'Choose a client' }]}
        >
          <Select
            {...clientSelectProps}
            placeholder="Search client by name"
            onSearch={(value) => {
              setClientSearch(value)
              clientSelectProps.onSearch?.(value)
            }}
            onBlur={() => {
              setClientSearch('')
            }}
            notFoundContent={
              searchedName ? (
                <Button type="link" onClick={enroll}>
                  {`Enroll new client "${searchedName}"`}
                </Button>
              ) : undefined
            }
          />
        </Form.Item>
      )}

      {isNewClient ? (
        <Card size="small" title="Contact details" style={{ marginBottom: 24 }}>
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
        </Card>
      ) : (
        <Form.Item
          key="existing-contact"
          label="Contact"
          name="contact_id"
          rules={[{ required: true, message: 'Choose a contact' }]}
        >
          <Select
            {...contactSelectProps}
            disabled={!clientId}
            placeholder={clientId ? 'Search contact' : 'Choose a client first'}
          />
        </Form.Item>
      )}

      {isNewClient ? (
        <Card size="small" title="Property details" style={{ marginBottom: 24 }}>
          <Form.Item
            label="Property type"
            name={['new_property', 'property_type_id']}
            rules={[{ required: true, message: 'Choose the property type' }]}
          >
            <Select {...propertyTypeSelectProps} placeholder="Property type" />
          </Form.Item>
          <Form.Item
            label="Square feet"
            name={['new_property', 'sqft']}
            rules={[{ required: true, type: 'number', min: 0, message: 'Enter the square feet' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            label="Address line 1"
            name={['new_property', 'address_line_1']}
            rules={[
              { required: true, whitespace: true, message: 'Address line 1 is required' },
              { max: 200, message: 'Keep it under 200 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label="Address line 2"
            name={['new_property', 'address_line_2']}
            rules={[{ max: 200, message: 'Keep it under 200 characters' }]}
          >
            <Input placeholder="Optional" />
          </Form.Item>
          <Form.Item
            label="City"
            name={['new_property', 'city']}
            rules={[
              { required: true, whitespace: true, message: 'City is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label="Province / state"
            name={['new_property', 'province_state']}
            rules={[
              { required: true, whitespace: true, message: 'Province or state is required' },
              { max: 100, message: 'Keep it under 100 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label="Postal code"
            name={['new_property', 'postal_code']}
            rules={[
              { required: true, whitespace: true, message: 'Postal code is required' },
              { max: 20, message: 'Keep it under 20 characters' },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label="Country code"
            name={['new_property', 'country_code']}
            normalize={(value: string | undefined) => value?.toUpperCase()}
            extra="Two letters, for example CA."
            rules={[
              { required: true, message: 'Country code is required' },
              { pattern: /^[A-Z]{2}$/, message: 'Use the 2 letter country code, for example CA' },
            ]}
          >
            <Input maxLength={2} />
          </Form.Item>
          <Form.Item>
            <Tooltip title={mapUrl ? undefined : 'Fill in the address to preview'}>
              {/* A disabled button swallows hover, so the tooltip sits on a wrapper. */}
              <span>
                <Button
                  icon={<EnvironmentOutlined />}
                  disabled={!mapUrl}
                  onClick={() => {
                    if (mapUrl) window.open(mapUrl, '_blank', 'noopener,noreferrer')
                  }}
                >
                  Preview in Google Maps
                </Button>
              </span>
            </Tooltip>
          </Form.Item>
          <Form.Item
            label="Parking instructions"
            name={['new_property', 'parking_instructions']}
            rules={[{ max: 1000, message: 'Keep it under 1000 characters' }]}
          >
            <Input.TextArea rows={2} placeholder="Optional" />
          </Form.Item>
        </Card>
      ) : (
        <Form.Item
          key="existing-property"
          label="Property"
          name="property_id"
          rules={[{ required: true, message: 'Choose a property' }]}
        >
          <Select
            {...propertySelectProps}
            disabled={!clientId}
            placeholder={clientId ? 'Search property' : 'Choose a client first'}
          />
        </Form.Item>
      )}
    </>
  )
}
```

#### Step 4: create `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
// Not used yet; T3C-F47 adds a cleaner list that reads through useList.
vi.mock('@refinedev/core', () => ({ useList: () => ({ result: { data: [] } }) }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

// No clients at all, so any search finds nothing and offers to enroll a new client.
const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [{ label: 'The Tidy Team', value: 'co1' }],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  property_types: [{ label: 'House', value: 'pt1' }],
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
})

async function enroll(name: string) {
  await userEvent.type(screen.getByLabelText('Client'), name)
  await userEvent.click(
    await screen.findByRole('button', { name: `Enroll new client "${name}"` }),
  )
}

describe('CleaningJobCreate: new client', () => {
  it('offers to enroll the typed name when the search finds no client', async () => {
    render(<CleaningJobCreate />)
    await userEvent.type(screen.getByLabelText('Client'), 'Acme Corp')
    expect(
      await screen.findByRole('button', { name: 'Enroll new client "Acme Corp"' }),
    ).toBeInTheDocument()
  })

  it('splits the typed name into first and last name and shows the new-client sections', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')

    expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
    expect(screen.getByLabelText('Last name')).toHaveValue('Corp')
    for (const label of [
      'Contact number',
      'Property type',
      'Square feet',
      'Address line 1',
      'Address line 2',
      'City',
      'Province / state',
      'Postal code',
      'Country code',
      'Parking instructions',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    // The existing-client pickers are gone, and the contact has no name inputs of its own.
    expect(screen.queryByLabelText('Client')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Contact')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Property')).not.toBeInTheDocument()
    expect(screen.getAllByLabelText('First name')).toHaveLength(1)
    expect(screen.getAllByLabelText('Last name')).toHaveLength(1)
  })

  it('puts a single typed word in the first name and asks for the last name', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme')
    expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
    expect(screen.getByLabelText('Last name')).toHaveValue('')
  })

  it('upper-cases the country code as it is typed', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')
    await userEvent.type(await screen.findByLabelText('Country code'), 'ca')
    expect(screen.getByLabelText('Country code')).toHaveValue('CA')
  })

  it('keeps Preview in Google Maps disabled until the address is complete, then opens the map', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')

    const preview = await screen.findByRole('button', { name: /Preview in Google Maps/ })
    expect(preview).toBeDisabled()

    await userEvent.type(screen.getByLabelText('Address line 1'), '1 Main St')
    await userEvent.type(screen.getByLabelText('City'), 'Edmonton')
    await userEvent.type(screen.getByLabelText('Province / state'), 'AB')
    await userEvent.type(screen.getByLabelText('Postal code'), 'T5J 0N3')
    expect(preview).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Country code'), 'ca')
    await vi.waitFor(() => {
      expect(preview).toBeEnabled()
    })

    await userEvent.click(preview)
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
      '_blank',
      'noopener,noreferrer',
    )
    open.mockRestore()
  })

  it('returns to the existing-client fields when "Choose an existing client instead" is clicked', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Choose an existing client instead' }),
    )

    expect(await screen.findByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
  })
})
```

**Gate (phase 2):**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/createJobForm.ts src/features/cleaning-jobs/createJobForm.test.ts src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx
pnpm vitest run src/features/cleaning-jobs
```

**Expect:** all files pass, 0 failed. `CleaningJobCreate.test.tsx` (from F45) still shows 6 passed; `CleaningJobCreate.newClient.test.tsx` shows 6 passed.

If a test in `CleaningJobCreate.newClient.test.tsx` fails because the "Enroll" button never shows, or the Client input cannot be found by label, **stop and report** the failing test name and message.

```bash
pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck
```

**Expect:** ESLint prints nothing; `tsc -b` exits 0. If `tsc` rejects `notFoundContent`, `onBlur` or `normalize`, **stop and report** the exact error.

**Commit 2 (component), commit 3 (test).**

### Phase 3: full checks

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm exec prettier --check src/features/cleaning-jobs
```

**Expect:** ESLint clean, `tsc -b` exits 0, vitest 0 failed, `All matched files use Prettier code style!`.

**Manual look (does not gate commits):** `pnpm db:start && pnpm dev`, sign in as `admin@example.com`, open `/cleaning-jobs/create`, type a name that matches no client, click **Enroll new client**. Check: the New client section (first and last name, pre-filled from what you typed), Contact details (contact number only) and Property details sections show; **Preview in Google Maps** is disabled until the address is filled, then opens a new tab on that address; **Choose an existing client instead** brings the Contact and Property pickers back.

## Rollback

Code only, no migration. Revert the commits of this plan (`git revert`), or delete the unpushed branch and cut it again from `main`.

## Conventional commits

Own branch: `feat/T3C-F46-Create-Cleaning-Job-New-Clients`, cut from `main` after T3C-F45 is merged. One PR for this ticket.

1. `feat(web): add new client fields to the create job form helpers`
   Stage: `src/features/cleaning-jobs/createJobForm.ts`, `src/features/cleaning-jobs/createJobForm.test.ts`
   Footer: `Refs: T3C-F46`, then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
2. `feat(web): enroll a new client from the create cleaning job screen`
   Stage: `src/features/cleaning-jobs/components/ClientContactPropertyFields.tsx`
   Body: `Adds contact and property inputs and a Google Maps preview button.`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
3. `test(web): cover enrolling a new client on the create job screen`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.
4. `docs(plans): add the T3C-F46 plan`
   Stage: `.claude/plans/T3C-F46-Create-Cleaning-Job-New-Clients.md`
   Footer: `Refs: T3C-F46`, then the `Co-Authored-By` line.

Commit 1 keeps the F45 suites green: its replaced test file still covers every F45 helper. Commit 2 keeps `CleaningJobCreate.test.tsx` (F45) green because existing-client behaviour is unchanged.
