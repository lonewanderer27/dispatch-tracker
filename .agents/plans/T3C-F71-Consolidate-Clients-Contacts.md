# T3C-F71 Consolidate the Contacts screen into Clients

> **Status: Draft, not approved.**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.
>
> **Phases.** One phase: move and database (Steps 1, 2, 2a), web code (Steps 3 to 5), unit tests (Step 6), removal of the Contacts screen (Step 7), e2e (Step 8), docs (Step 9). Each step group is its own commit; the list is in "Conventional commits".
>
> **Revised 2026-12-09:** adds contact search on the Clients list (Step 2a, one small migration) and "Add a contact now" on Create Client (Step 5d). Both override any earlier text that says otherwise.

## Why

Source: user story T3C-F71 (Frontend, Medium): "Consolidate Clients & Contact List Screens: consolidate the Contacts list into Clients screen".

The sidebar has two screens for one thing. **Contacts** (`/contacts`) lists every contact with its client. **Clients** (`/clients`) lists the clients. A contact only exists for a client (`contacts.client_id` is not null), so the contact belongs on the client's screens. The result:

- The Clients list gets a **Contacts** column (each contact's name and number).
- The Clients list search also finds a client by its contacts' names and numbers.
- The Edit Client page gets a **Contacts** section (add, update, delete), built like the Properties section on the same page (T3C-B66/B67).
- The Create Client page gets an **Add a contact now** tick box, built like **Add a property now**.
- The Contacts sidebar item, routes and pages are removed.

One small database change: a read-only function `contact_search(clients)` used by the list search (Step 2a). The `contacts` table, its RLS and its pgTAP tests stay as they are.

## Facts (verified 2026-12-09)

1. Branch `main` at `4ebb166`. Working tree has unrelated changes (`deno.lock`, `package.json`, untracked plans, `e2e/demo/`, `playwright.demo.config.ts`): leave them alone.
2. `src/features/contacts/` holds `routes.tsx` (resource `contacts`, label `Contacts`, icon `PhoneOutlined`, routes `/contacts`, `/contacts/create`, `/contacts/edit/:id`), `pages/ContactList.tsx` + `ContactList.test.tsx`, `pages/ContactCreate.tsx`, `pages/ContactEdit.tsx`, `utils/contactChannels.ts` + `contactChannels.test.ts`.
3. `ContactCreate.tsx` and `ContactEdit.tsx` use these fields and rules: Client (select, required, only on the old pages), First name (required, whitespace, max 100), Last name (required, whitespace, max 100), Contact number (required, whitespace), Messenger link (max 500, optional), WhatsApp (max 50, optional). Blank Messenger and WhatsApp become `null` through `blankChannelsToNull` (`contactChannels.ts`).
4. `contactChannels.ts` exports only `blankChannelsToNull`. Its only users are `ContactCreate.tsx` and `ContactEdit.tsx`.
5. `src/app/features.ts` imports `contactsFeature` (line `import { contactsFeature } from '@/features/contacts/routes'`) and lists `contactsFeature,` between `clientsFeature,` and `cleanersFeature,`.
6. `src/types/db.ts` line 16 `export type Contact = Tables<'contacts'>`; line 19 `ClientListRow` (`ClientRow & { preferred_cleaners: ... }`); line 22 `export type ContactRow = Contact & { clients: { name: string } | null }`. `ContactRow` is used only inside `src/features/contacts/`.
7. `ClientList.tsx` reads `clients` with `useTable` and `meta.select` `'*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))'`. Columns: Name, Company, Properties, Preferred cleaners, Actions.
8. `ClientEdit.tsx` ends with `{id ? <ClientPropertiesSection clientId={id} /> : null}` inside `<Edit>`, after `</Form>`. `ClientPropertiesSection.tsx` keeps its chosen property in the URL param `property` (`?property=<id>` or `new`) and uses `resolveSelection`.
9. Cleaning jobs read contacts through the Refine data provider by resource name (`useList({ resource: 'contacts' })` in `ClientContactFields.tsx`, `useContactChannels.ts`, `CleaningJobEdit.tsx`). Refine does not need the resource registered for `useList`, `useCreate`, `useUpdate`, `useDelete` (the cleaners merge relied on the same fact). So removing the `contacts` resource does not break them.
10. `src/app/providers/dataProvider.ts` maps the unique-constraint error `contacts_client_person_key` to "This contact already exists for this client." (`duplicateMessages.ts`). It applies to Refine mutations, so the new section must save through Refine hooks (`useCreate`, `useUpdate`, `useDelete`), not through `supabase.from(...)`. A feature may not import `src/app/`.
11. `src/app/providers/accessControlProvider.ts` lists `'contacts'` in `ADMIN_WRITE_ONLY`, and `accessControlProvider.test.ts` tests it. Both stay unchanged (harmless; the table keeps its Admin-only writes in the database).
12. `e2e/clients.spec.ts` has one test, "an Admin creates and edits a client and its contact, then deletes the client". Its contact part goes to `/contacts/create`, `listWhere('contacts', ...)` and `/contacts` and ends by checking the contact is gone after the client delete.
13. `ClientList.test.tsx` builds `rows: ClientListRow[]` with no `contacts` and asserts the exact `meta.select` string in its first test.
14. `src/features/clients/api/deleteClient.ts` calls `delete_client`, which deletes the client's contacts too (unit-tested in `deleteClient.test.ts`; pgTAP covers the database side).
15. `ClientCreate.tsx` has `FormValues` with `new_property?: PropertyValues`, a `withProperty` state, an `Add a property now` `Checkbox`, and `PropertyFields namePath={NEW_PROPERTY_PATH}` shown inside the form when ticked. `onFinish` calls `saveClient` (returns the new client id), invalidates the clients list, then (when ticked) `createClientProperty`. If the property fails it shows `Client saved, but the property was not: <reason>` and navigates to `/clients/edit/<id>`. There is no `ClientCreate.test.tsx`.
16. `SearchBar` + `searchFilters(text, fields)` (`src/shared/search/`) turn each typed word into one Refine `or` filter of `contains` over `fields`, which the Supabase provider sends as `or=(f1.ilike.*w*,f2.ilike.*w*)`. A filter can only name columns of the table being listed. PostgREST cannot filter the parent rows by a column of an embedded table inside an `or`, so the contacts need a column of `clients` that holds their text. PostgREST allows that as a **computed column**: a function `f(clients)` that returns a scalar can be selected, filtered and used inside `or` like a column.
17. Latest migration is `supabase/migrations/0074_client_property_rpcs.sql`; the next is `0075`. Functions there use `security invoker`, `set search_path = public`, then `revoke execute ... from public, anon;` and `grant execute ... to authenticated;`. pgTAP tests set a role with `set local role authenticated;` and `select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated"}', true);` (see `supabase/tests/database/contacts.test.sql`, fixtures: Alice `aaaaaaaa-0000-0000-0000-00000000000a` is a User, Carol `cccccccc-0000-0000-0000-00000000000c` is an Admin).
18. Scripts: `pnpm lint`, `pnpm typecheck` (`tsc -b`), `pnpm test` (`vitest run`), `pnpm format:check`, `pnpm test:all`.

## Decisions already made (do not reopen)

- Option 1 of the comparison: a Contacts **section on Edit Client** plus a **column on the Clients list**. No expandable rows (they would add list state to the URL, [0014](../../docs/architecture/0014-List-State-In-URL.md)).
- The section copies the Properties pattern: a dropdown of the client's contacts, **Add contact**, **Delete contact** (Popconfirm), the form, **Update** / **Create contact**. The chosen contact is kept in the URL param `contact` (`?contact=<id>` or `new`); with no param the first contact is chosen.
- The section saves through Refine hooks from `@refinedev/core` (`useList`, `useCreate`, `useUpdate`, `useDelete`, `useInvalidate`), with `successNotification: false` and `errorNotification: false`, and shows its own `message`. No new `api/` files and no database function.
- Required fields stay as they are today (First name, Last name, Contact number). No database change.
- `blankChannelsToNull` and its test move to `src/features/clients/utils/contactChannels.ts` with `git mv`.
- The Contacts sidebar item, the `/contacts*` routes, `src/features/contacts/` and the `ContactRow` type are deleted. `accessControlProvider` is left alone.
- No new architecture decision file: this is a screen merge plus one read-only function, not a change to access control, the data model or auth.
- **Search:** a computed column `contact_search(clients)` (Step 2a) returns the text of all of a client's contacts (first name, last name, number). `ClientList` searches `['name', 'contact_search']`. One function, no table, no new grant on a table, no change to RLS: the function is `security invoker`, so a caller sees only the contacts RLS lets them read. The search box placeholder becomes `Search clients or contacts`.
- **Create Client:** an **Add a contact now** tick box, below **Add a property now**, shows the contact fields (path `new_contact`). On save the client is saved first (`saveClient`), then the contact is created with Refine `useCreate`. If the contact fails, show `Client saved, but the contact was not: <reason>` and go to `/clients/edit/<id>`, exactly as the property does. When both boxes are ticked the property is created first, then the contact; either failure stops and sends the user to Edit Client.
- `ClientCreate` has no unit test today and gets none here; the e2e in Step 8 covers the Create Client contact path.
- The contact fields are one shared component, `ContactFields` (in `src/features/clients/components/`), used by the Edit section and the Create page, as `PropertyFields` is for properties. The trimming and blank-to-null step is one function, `toContactInput` (in `contactInput.ts`), used by both.

**Open questions (do not block):**
- A contact's Messenger link and WhatsApp are not searched (the old Contacts search did not search them either).
- The Contacts section shows for every role who can open Edit Client, as the Properties section does. A User's writes are refused by the database and shown as an error message.

## Out of scope

- Seeds, and any change to the `contacts` table or its RLS.
- Searching the cleaning jobs list by contact (it has its own search).
- Changing which contact fields are required.
- The cleaning job screens that read contacts.
- `e2e/demo/` and `playwright.demo.config.ts` (untracked, not part of this change; they do not mention contacts).

## Steps

### Step 0: branch and baseline

```bash
git switch -c feat/T3C-F71-Consolidate-Clients-Contacts
pnpm test
```

Expect: branch created; all vitest tests pass. If the baseline is red, stop and report.

### Step 1: move `contactChannels` into the clients feature

```bash
mkdir -p src/features/clients/utils
git mv src/features/contacts/utils/contactChannels.ts src/features/clients/utils/contactChannels.ts
git mv src/features/contacts/utils/contactChannels.test.ts src/features/clients/utils/contactChannels.test.ts
```

In `src/features/clients/utils/contactChannels.test.ts` find the import line that contains `@/features/contacts/utils/contactChannels` and replace `@/features/contacts/utils/contactChannels` with `@/features/clients/utils/contactChannels`.

In `src/features/contacts/pages/ContactCreate.tsx` and `src/features/contacts/pages/ContactEdit.tsx` find `from '@/features/contacts/utils/contactChannels'` and replace with `from '@/features/clients/utils/contactChannels'`. (These two pages are deleted in Step 7; they must compile until then. ESLint's no-cross-feature rule may flag this import; if `pnpm lint` fails only on those two lines, **continue**, Step 7 removes them.)

**Gate:** `pnpm exec vitest run src/features/clients/utils/contactChannels.test.ts`
**Expect:** the test file passes.

### Step 2: types

In `src/types/db.ts` replace

```ts
export type ClientListRow = ClientRow & {
  preferred_cleaners: { cleaner_id: string; cleaners: Cleaner | null }[]
}
```

with

```ts
// A contact as the clients list shows it.
export type ClientListContact = Pick<Contact, 'id' | 'first_name' | 'last_name' | 'contact_no'>
export type ClientListRow = ClientRow & {
  preferred_cleaners: { cleaner_id: string; cleaners: Cleaner | null }[]
  contacts: ClientListContact[]
}
```

Leave the `ContactRow` line for now (Step 7 removes it).

**Gate:** `pnpm typecheck`
**Expect:** errors only in `src/features/clients/pages/ClientList.test.tsx` (rows lack `contacts`), which Step 6 fixes. Any other error: stop and report.

### Step 2a: database, the contact search column

New file `supabase/migrations/0075_client_contact_search.sql`, in full:

```sql
-- T3C-F71: contact_search(clients) is the text of all of a client's contacts (first name, last name,
-- number). PostgREST treats a function of a table row as a computed column, so the clients list can
-- search it like a column: ?or=(name.ilike.*amy*,contact_search.ilike.*amy*).
-- security invoker: the caller sees only the contacts that RLS lets them read.
create or replace function public.contact_search(c public.clients)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    string_agg(concat_ws(' ', ct.first_name, ct.last_name, ct.contact_no), ' ' order by ct.id),
    ''
  )
  from public.contacts ct
  where ct.client_id = c.id
$$;

revoke execute on function public.contact_search(public.clients) from public, anon;
grant execute on function public.contact_search(public.clients) to authenticated;
```

New file `supabase/tests/database/contact_search.test.sql`, in full:

```sql
-- pgTAP: contact_search(clients) is the text of a client's contacts.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice the User role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Has Contacts'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'No Contacts');
insert into public.contacts (client_id, first_name, last_name, contact_no) values
  ('c1000000-0000-0000-0000-000000000001', 'Amy', 'Adams', '0400 000 001'),
  ('c1000000-0000-0000-0000-000000000001', 'Zoe', 'Young', '0400 000 002');

set local role anon;
select throws_ok(
  $$select public.contact_search(c) from public.clients c$$,
  '42501',
  null,
  'anon cannot run contact_search'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select like(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000001'),
  '%Amy Adams 0400 000 001%',
  'contact_search holds the first name, last name and number of a contact'
);
select like(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000001'),
  '%Zoe Young 0400 000 002%',
  'contact_search holds every contact of the client'
);
select is(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000002'),
  '',
  'a client with no contacts gives an empty string'
);
select is(
  (select count(*) from public.clients c where public.contact_search(c) ilike '%adams%'),
  1::bigint,
  'filtering clients on contact_search finds the client by a contact last name'
);
reset role;

select * from finish();
rollback;
```

Then regenerate the types:

```bash
pnpm db:reset
```

**Gate:**
```bash
pnpm test:db
rtk grep -n "contact_search" src/types/database.types.ts
```
**Expect:** all pgTAP files pass, including `contact_search.test.sql` (5 of 5); the grep finds `contact_search` in the generated `Functions`. `src/types/database.types.ts` is generated by `pnpm db:reset`: do not edit it by hand. If the migration fails to apply, or pgTAP fails, **stop and report**.

**Check the filter works over REST** (this is the one thing the unit tests cannot prove; the e2e in Step 8 proves it in the browser, but check it here first so a failure is found early):

```bash
pnpm exec supabase status -o env | rtk grep -n "API_URL\|ANON_KEY"
```
Then sign in is not needed to see the error shape: an anon call must be refused, which shows PostgREST knows the column (a wrong column name would say "column does not exist" instead of "permission denied"):
```bash
curl -s "$API_URL/rest/v1/clients?select=id&or=(name.ilike.*x*,contact_search.ilike.*x*)" -H "apikey: $ANON_KEY"
```
**Expect:** a JSON error with code `42501` (permission denied). If it says `column clients.contact_search does not exist` or code `PGRST204`, **stop and report**.

### Step 3: pure helpers (new files, in full)

`src/features/clients/utils/contactName.ts`:

```ts
/** The first and last name, skipping a missing or blank last name. */
export function contactFullName(contact: {
  first_name: string
  last_name: string | null
}): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' ')
}
```

`src/features/clients/utils/contactInput.ts`:

```ts
import { blankChannelsToNull } from '@/features/clients/utils/contactChannels'
import type { Contact } from '@/types/db'

/** The values of the contact form. Missing keys are fields the user has not touched. */
export interface ContactValues {
  first_name?: string
  last_name?: string
  contact_no?: string
  messenger_link?: string | null
  whatsapp?: string | null
}

const KEYS: (keyof ContactValues)[] = [
  'first_name',
  'last_name',
  'contact_no',
  'messenger_link',
  'whatsapp',
]

/** A saved contact as form values: a missing value is an empty string, so the inputs stay controlled. */
export function toContactFormValues(contact: Contact): ContactValues {
  return {
    first_name: contact.first_name,
    last_name: contact.last_name ?? '',
    contact_no: contact.contact_no ?? '',
    messenger_link: contact.messenger_link ?? '',
    whatsapp: contact.whatsapp ?? '',
  }
}

function text(value: string | null | undefined): string {
  return (value ?? '').trim()
}

/** What is saved for a contact: the three required texts trimmed, a blank Messenger or WhatsApp null. */
export interface ContactInput {
  first_name: string
  last_name: string
  contact_no: string
  messenger_link: string | null
  whatsapp: string | null
}

/** The form values as the row to save. Used by Edit Client (section) and Create Client. */
export function toContactInput(values: ContactValues): ContactInput {
  return blankChannelsToNull({
    first_name: text(values.first_name),
    last_name: text(values.last_name),
    contact_no: text(values.contact_no),
    messenger_link: values.messenger_link ?? null,
    whatsapp: values.whatsapp ?? null,
  })
}

/** True when the form differs from the saved values, ignoring spaces at the ends. */
export function hasContactChanges(initial: ContactValues, values: ContactValues | undefined): boolean {
  if (values === undefined) return false
  return KEYS.some((key) => text(initial[key]) !== text(values[key]))
}
```

`src/features/clients/utils/resolveContactSelection.ts`:

```ts
import type { Contact } from '@/types/db'

/** The URL param that holds the chosen contact id, or `new` while a contact is being added. */
export const CONTACT_PARAM = 'contact'
export const NEW_CONTACT_PARAM = 'new'

export type ContactSelection =
  { mode: 'add' } | { mode: 'edit'; contact: Contact } | { mode: 'empty' }

/**
 * What the Contacts section shows. `new` is add mode. Otherwise the contact with that id, and when
 * the param is missing or matches nothing, the first contact. A client with none is `empty`.
 */
export function resolveContactSelection(param: string | null, contacts: Contact[]): ContactSelection {
  if (param === NEW_CONTACT_PARAM) return { mode: 'add' }
  const contact = contacts.find((candidate) => candidate.id === param) ?? contacts[0]
  return contact ? { mode: 'edit', contact } : { mode: 'empty' }
}
```

**Gate:** `pnpm typecheck`
**Expect:** same single remaining error source as Step 2 (`ClientList.test.tsx`).

### Step 4: the list column component (new file, in full)

`src/features/clients/components/ClientContactSummary.tsx`:

```tsx
import { useMemo } from 'react'
import { Flex } from 'antd'
import { contactFullName } from '@/features/clients/utils/contactName'
import type { ClientListContact } from '@/types/db'

interface Props {
  contacts: ClientListContact[]
}

/** A client's contacts, one per line as "Name, number", in name order. No contacts shows a dash. */
export function ClientContactSummary({ contacts }: Props) {
  const lines = useMemo(
    () =>
      [...contacts]
        .sort(
          (a, b) =>
            (a.last_name ?? '').localeCompare(b.last_name ?? '') ||
            a.first_name.localeCompare(b.first_name),
        )
        .map((contact) => ({
          id: contact.id,
          text: [contactFullName(contact), contact.contact_no?.trim() ?? '']
            .filter((part) => part !== '')
            .join(', '),
        })),
    [contacts],
  )
  if (lines.length === 0) return <>-</>
  return (
    <Flex vertical gap={2}>
      {lines.map((line) => (
        <span key={line.id}>{line.text}</span>
      ))}
    </Flex>
  )
}
```

### Step 4b: the shared contact fields (new file, in full)

`src/features/clients/components/ContactFields.tsx`:

```tsx
import { Col, Form, Input } from 'antd'

interface Props {
  /** Where the contact sits in the form: `[]` when the whole form is the contact, else a path such as `['new_contact']`. */
  namePath: (string | number)[]
}

/**
 * The contact form fields, as columns for the parent `<Row>`. Edit Client uses it with the whole form
 * as the contact, Create Client with the values under `new_contact`.
 */
export function ContactFields({ namePath }: Props) {
  return (
    <>
      <Col xs={24} lg={6}>
        <Form.Item
          label="First name"
          name={[...namePath, 'first_name']}
          rules={[
            { required: true, whitespace: true, message: 'First name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col xs={24} lg={6}>
        <Form.Item
          label="Last name"
          name={[...namePath, 'last_name']}
          rules={[
            { required: true, whitespace: true, message: 'Last name is required' },
            { max: 100, message: 'Keep it under 100 characters' },
          ]}
        >
          <Input />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="Contact number"
          name={[...namePath, 'contact_no']}
          rules={[{ required: true, whitespace: true, message: 'Contact number is required' }]}
        >
          <Input placeholder="As entered, e.g. +61 400 000 000" />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="Messenger link"
          name={[...namePath, 'messenger_link']}
          rules={[{ max: 500, message: 'Keep it under 500 characters' }]}
        >
          <Input placeholder="Optional, e.g. https://m.me/username" />
        </Form.Item>
      </Col>
      <Col xs={24} lg={12}>
        <Form.Item
          label="WhatsApp"
          name={[...namePath, 'whatsapp']}
          rules={[{ max: 50, message: 'Keep it under 50 characters' }]}
        >
          <Input inputMode="tel" placeholder="Optional, e.g. +61 400 000 000" />
        </Form.Item>
      </Col>
    </>
  )
}
```

### Step 5: the Contacts section, and wiring

**5a.** New file `src/features/clients/components/ClientContactsSection.tsx`, in full:

```tsx
import { useEffect, useMemo, useState } from 'react'
import { useCreate, useDelete, useInvalidate, useList, useUpdate } from '@refinedev/core'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Divider,
  Flex,
  Form,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Typography,
  message,
} from 'antd'
import { useSearchParams } from 'react-router'
import { ContactFields } from '@/features/clients/components/ContactFields'
import { contactFullName } from '@/features/clients/utils/contactName'
import {
  hasContactChanges,
  toContactFormValues,
  toContactInput,
  type ContactValues,
} from '@/features/clients/utils/contactInput'
import {
  CONTACT_PARAM,
  NEW_CONTACT_PARAM,
  resolveContactSelection,
} from '@/features/clients/utils/resolveContactSelection'
import type { Contact } from '@/types/db'

// The whole form is the contact, so its values sit at the root. A stable array: the form watches it.
const WHOLE_FORM: (string | number)[] = []
const NO_VALUES: ContactValues = {}
const NO_CONTACTS: Contact[] = []
// The data provider shows the error itself otherwise; this section shows its own messages.
const QUIET = { successNotification: false, errorNotification: false } as const

interface Props {
  clientId: string
}

/**
 * The contacts of one client on the Edit Client page: a dropdown, the contact fields for the chosen
 * contact, and Add, Update and Delete. The chosen contact is kept in the URL (`?contact=<id>`, or
 * `?contact=new` while adding). With no param the first contact is chosen.
 */
export function ClientContactsSection({ clientId }: Props) {
  const invalidate = useInvalidate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<ContactValues>()
  const [busy, setBusy] = useState(false)
  const { mutateAsync: createContact } = useCreate()
  const { mutateAsync: updateContact } = useUpdate()
  const { mutateAsync: deleteContact } = useDelete()

  const { result, query } = useList<Contact>({
    resource: 'contacts',
    pagination: { mode: 'off' },
    filters: [{ field: 'client_id', operator: 'eq', value: clientId }],
    sorters: [
      { field: 'last_name', order: 'asc' },
      { field: 'first_name', order: 'asc' },
    ],
  })
  const contacts = result.data ?? NO_CONTACTS
  const isLoaded = query.isSuccess
  const error = query.error

  const selection = resolveContactSelection(searchParams.get(CONTACT_PARAM), contacts)
  const savedContact = selection.mode === 'edit' ? selection.contact : undefined
  const selectionKey = savedContact ? savedContact.id : selection.mode
  const initial = useMemo(
    () => (savedContact ? toContactFormValues(savedContact) : NO_VALUES),
    [savedContact],
  )

  // Only a change of the chosen contact resets the form. A refetch of the same contact must not
  // wipe what the user has typed.
  useEffect(() => {
    if (!isLoaded || selection.mode === 'empty') return
    form.resetFields()
    form.setFieldsValue(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, selectionKey, form])

  const values = Form.useWatch(WHOLE_FORM, form) as ContactValues | undefined
  const dirty = selection.mode !== 'empty' && hasContactChanges(initial, values)

  function setParam(value: string | null) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value === null) next.delete(CONTACT_PARAM)
      else next.set(CONTACT_PARAM, value)
      return next
    })
  }

  // Never drop typed changes silently.
  function confirmDiscard(proceed: () => void) {
    if (!dirty) {
      proceed()
      return
    }
    Modal.confirm({
      title: 'Discard your changes?',
      content: 'What you typed for this contact has not been saved yet.',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: proceed,
    })
  }

  async function refresh() {
    await invalidate({ resource: 'contacts', invalidates: ['list'] })
    await invalidate({ resource: 'clients', invalidates: ['list'] })
  }

  async function onFinish(formValues: ContactValues) {
    setBusy(true)
    try {
      const input = toContactInput(formValues)
      if (selection.mode === 'add') {
        const created = await createContact({
          resource: 'contacts',
          values: { ...input, client_id: clientId },
          ...QUIET,
        })
        await refresh()
        void message.success('Contact added')
        setParam((created.data as Contact).id)
      } else if (selection.mode === 'edit') {
        await updateContact({
          resource: 'contacts',
          id: selection.contact.id,
          values: input,
          ...QUIET,
        })
        await refresh()
        void message.success('Contact updated')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'The change failed')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (selection.mode !== 'edit') return
    setBusy(true)
    try {
      await deleteContact({ resource: 'contacts', id: selection.contact.id, ...QUIET })
      await refresh()
      void message.success('Contact deleted')
      setParam(null)
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <Divider />
      <Typography.Title level={4}>Contacts</Typography.Title>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Form
        form={form}
        layout="vertical"
        onFinish={(formValues: ContactValues) => void onFinish(formValues)}
      >
        {!isLoaded && !error ? <Spin /> : null}
        {isLoaded ? (
          <>
            <Flex gap={8} align="end" wrap style={{ marginBottom: 16 }}>
              <Flex vertical gap={4} style={{ flex: 1, minWidth: 240 }}>
                <label htmlFor="client-contact-select">Contact</label>
                <Select
                  id="client-contact-select"
                  value={savedContact?.id}
                  placeholder={selection.mode === 'add' ? 'Adding a new contact' : 'Choose a contact'}
                  disabled={contacts.length === 0}
                  options={contacts.map((contact) => ({
                    value: contact.id,
                    label: contactFullName(contact),
                  }))}
                  onChange={(id: string) => {
                    confirmDiscard(() => {
                      setParam(id)
                    })
                  }}
                />
              </Flex>
              <Button
                icon={<PlusOutlined aria-hidden />}
                disabled={selection.mode === 'add'}
                onClick={() => {
                  confirmDiscard(() => {
                    setParam(NEW_CONTACT_PARAM)
                  })
                }}
              >
                Add contact
              </Button>
              {selection.mode === 'edit' ? (
                <Popconfirm
                  title={`Delete ${contactFullName(selection.contact)}?`}
                  description="This cannot be undone."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  cancelText="Cancel"
                  onConfirm={() => void onDelete()}
                >
                  <Button danger icon={<DeleteOutlined aria-hidden />} loading={busy}>
                    Delete contact
                  </Button>
                </Popconfirm>
              ) : null}
            </Flex>
            {selection.mode === 'empty' ? (
              <Typography.Paragraph type="secondary">
                This client has no contacts yet.
              </Typography.Paragraph>
            ) : (
              <>
                <Row gutter={16}>
                  <ContactFields namePath={WHOLE_FORM} />
                </Row>
                <Flex gap={8}>
                  {selection.mode === 'add' ? (
                    <>
                      <Button type="primary" htmlType="submit" loading={busy}>
                        Create contact
                      </Button>
                      <Button
                        onClick={() => {
                          confirmDiscard(() => {
                            setParam(null)
                          })
                        }}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button type="primary" htmlType="submit" loading={busy} disabled={!dirty}>
                      Update
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </>
        ) : null}
      </Form>
    </section>
  )
}
```

Before relying on `useList`'s return shape, open `src/features/cleaning-jobs/hooks/useContactChannels.ts`: it destructures `{ result }` and reads `result.data`. This plan also reads `query.isSuccess` and `query.error` from the same hook. If the installed Refine version has no `query` on the `useList` return (check with `rtk grep -n "query" node_modules/@refinedev/core/dist/hooks/data/useList.d.ts`), **stop and report**.

**5b.** `src/features/clients/pages/ClientEdit.tsx`:

- Find `import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'` and replace with
  ```ts
  import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
  import { ClientPropertiesSection } from '@/features/clients/components/ClientPropertiesSection'
  ```
- Find `      {id ? <ClientPropertiesSection clientId={id} /> : null}` and replace with
  ```tsx
        {id ? <ClientContactsSection clientId={id} /> : null}
        {id ? <ClientPropertiesSection clientId={id} /> : null}
  ```
  (keep the 6-space indent of the original line for both new lines, i.e. use the same indent as the line you replace).

**5c.** `src/features/clients/pages/ClientList.tsx`:

- Find `import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'` and replace with
  ```ts
  import { ClientContactSummary } from '@/features/clients/components/ClientContactSummary'
  import { ClientPropertyAddresses } from '@/features/clients/components/ClientPropertyAddresses'
  ```
- Find `      onSearch: (values: SearchValues) => searchFilters(values.q, ['name']),` and replace with `      onSearch: (values: SearchValues) => searchFilters(values.q, ['name', 'contact_search']),`.
- Find `placeholder="Search clients"` and replace with `placeholder="Search clients or contacts"`.
- Find `          '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))',` and replace with
  ```
            '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), contacts(id, first_name, last_name, contact_no)',
  ```
- Find the line `          title="Properties"` and, **above** the `<Table.Column<ClientListRow>` line that opens it, insert a new column. The anchor is this block; replace it with the block below it:

  find:
  ```tsx
          title="Properties"
  ```
  The `<Table.Column<ClientListRow>` that holds it is the line right before. Insert, before that opening line:
  ```tsx
        <Table.Column<ClientListRow>
          title="Contacts"
          render={(_, record) => <ClientContactSummary contacts={record.contacts} />}
        />
  ```

**5d.** `src/features/clients/pages/ClientCreate.tsx` (Add a contact now). Apply every edit below.

1. Find the line `import { useInvalidate } from '@refinedev/core'` and replace it with:
   ```ts
   import { useCreate, useInvalidate } from '@refinedev/core'
   ```
2. Find `import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'` and replace with:
   ```ts
   import { ContactFields } from '@/features/clients/components/ContactFields'
   import { PreferredCleanerSelect } from '@/features/clients/components/PreferredCleanerSelect'
   ```
3. Find `import { CLIENT_PROPERTIES_KEY } from '@/features/clients/utils/clientPropertyKeys'` and replace with:
   ```ts
   import { CLIENT_PROPERTIES_KEY } from '@/features/clients/utils/clientPropertyKeys'
   import { toContactInput, type ContactValues } from '@/features/clients/utils/contactInput'
   ```
4. Find
   ```ts
     /** Read only when "Add a property now" is ticked. */
     new_property?: PropertyValues
   }
   ```
   and replace with
   ```ts
     /** Read only when "Add a property now" is ticked. */
     new_property?: PropertyValues
     /** Read only when "Add a contact now" is ticked. */
     new_contact?: ContactValues
   }
   ```
5. Find `const NEW_PROPERTY_PATH: (string | number)[] = ['new_property']` and replace with:
   ```ts
   const NEW_PROPERTY_PATH: (string | number)[] = ['new_property']
   // A stable array: the contact fields use this path.
   const NEW_CONTACT_PATH: (string | number)[] = ['new_contact']
   ```
6. Find `  const [withProperty, setWithProperty] = useState(false)` and replace with:
   ```ts
     const [withProperty, setWithProperty] = useState(false)
     const [withContact, setWithContact] = useState(false)
     const { mutateAsync: createContact } = useCreate()
   ```
7. Find the comment and the opening of `onFinish`:
   ```ts
     // The client and its preferred cleaners are saved together by save_client. A property, when one is
     // added, is created next, because it needs the new client's id.
   ```
   and replace with:
   ```ts
     // The client and its preferred cleaners are saved together by save_client. A property and a
     // contact, when they are added, are created next, because they need the new client's id.
   ```
8. Find
   ```ts
         void message.success('Client created')
         void navigate('/clients')
   ```
   and replace with:
   ```ts
         if (withContact && values.new_contact) {
           try {
             await createContact({
               resource: 'contacts',
               values: { ...toContactInput(values.new_contact), client_id: clientId },
               successNotification: false,
               errorNotification: false,
             })
             await invalidate({ resource: 'clients', invalidates: ['list'] })
           } catch (err) {
             // The client is saved already. Send the user to it, so the contact can be fixed there.
             const reason = err instanceof Error ? err.message : 'the contact could not be saved'
             void message.error(`Client saved, but the contact was not: ${reason}`)
             void navigate(`/clients/edit/${clientId}`)
             return
           }
         }
         void message.success('Client created')
         void navigate('/clients')
   ```
9. Find the end of the form:
   ```tsx
           {withProperty ? (
             <Row gutter={16}>
               <PropertyFields namePath={NEW_PROPERTY_PATH} requireSqft={false} fourAcross />
             </Row>
           ) : null}
   ```
   and replace with:
   ```tsx
           {withProperty ? (
             <Row gutter={16}>
               <PropertyFields namePath={NEW_PROPERTY_PATH} requireSqft={false} fourAcross />
             </Row>
           ) : null}
           <Checkbox
             checked={withContact}
             onChange={(event) => {
               setWithContact(event.target.checked)
             }}
             style={{ marginBottom: 16 }}
           >
             Add a contact now
           </Checkbox>
           {withContact ? (
             <Row gutter={16}>
               <ContactFields namePath={NEW_CONTACT_PATH} />
             </Row>
           ) : null}
   ```
   Keep the indentation of the lines you replace.

**Gate:** `pnpm typecheck`
**Expect:** only the `ClientList.test.tsx` error from Step 2 remains.

### Step 6: unit tests

**6a.** `src/features/clients/pages/ClientList.test.tsx` edits:

- In the `rows` array, find
  ```
        { cleaner_id: 'k9', cleaners: null },
      ],
  ```
  and replace with
  ```
        { cleaner_id: 'k9', cleaners: null },
      ],
      contacts: [
        { id: 'k1', first_name: 'Zoe', last_name: 'Young', contact_no: '0400 000 002' },
        { id: 'k2', first_name: 'Amy', last_name: 'Adams', contact_no: '0400 000 001' },
      ],
  ```
- Find the second row's `    preferred_cleaners: [],` (the only line with exactly that text) and replace with
  ```
      preferred_cleaners: [],
      contacts: [],
  ```
  (match the original indentation: 4 spaces for both lines).
- In the first test, find `'*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name))',` and replace with `'*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), contacts(id, first_name, last_name, contact_no)',`.
- Find the test `it('shows a search box and searches the client name', () => {` and replace its title with `it('shows a search box and searches the client name and its contacts', () => {`. In it, find `screen.getByRole('textbox', { name: 'Search clients' })` and replace with `screen.getByRole('textbox', { name: 'Search clients or contacts' })`. In the same test, find
  ```
          value: [{ field: 'name', operator: 'contains', value: 'harbour' }],
  ```
  and replace with
  ```
          value: [
            { field: 'name', operator: 'contains', value: 'harbour' },
            { field: 'contact_search', operator: 'contains', value: 'harbour' },
          ],
  ```
- Add this test inside `describe('ClientList', ...)`, before its closing `})`:
  ```tsx
    it('shows each client contacts as "Name, number" in name order, and a dash when there are none', () => {
      useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
      render(
        <MemoryRouter>
          <ClientList />
        </MemoryRouter>,
      )
      expect(screen.getByRole('columnheader', { name: 'Contacts' })).toBeInTheDocument()
      const first = screen.getByRole('row', { name: /Xavier Ashby/ })
      const lines = within(first)
        .getAllByText(/0400 000 00/)
        .map((line) => line.textContent)
      expect(lines).toEqual(['Amy Adams, 0400 000 001', 'Zoe Young, 0400 000 002'])
      const second = screen.getByRole('row', { name: /Yara Bexley/ })
      expect(within(second).getAllByText('-').length).toBeGreaterThan(0)
    })
  ```
  The second row's Preferred cleaners column also shows a dash, so the assertion is `> 0`.

**6b.** New tests (in full):

`src/features/clients/utils/contactName.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { contactFullName } from '@/features/clients/utils/contactName'

describe('contactFullName', () => {
  it('joins the first and last name', () => {
    expect(contactFullName({ first_name: 'Amy', last_name: 'Adams' })).toBe('Amy Adams')
  })

  it('skips a missing or blank last name', () => {
    expect(contactFullName({ first_name: 'Amy', last_name: null })).toBe('Amy')
    expect(contactFullName({ first_name: 'Amy', last_name: '  ' })).toBe('Amy')
  })
})
```

`src/features/clients/utils/contactInput.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  hasContactChanges,
  toContactFormValues,
  toContactInput,
} from '@/features/clients/utils/contactInput'
import type { Contact } from '@/types/db'

const contact: Contact = {
  id: 'k1',
  client_id: 'c1',
  first_name: 'Amy',
  last_name: 'Adams',
  contact_no: '0400 000 001',
  messenger_link: null,
  whatsapp: null,
}

describe('toContactFormValues', () => {
  it('turns a missing value into an empty string', () => {
    expect(toContactFormValues(contact)).toEqual({
      first_name: 'Amy',
      last_name: 'Adams',
      contact_no: '0400 000 001',
      messenger_link: '',
      whatsapp: '',
    })
  })
})

describe('toContactInput', () => {
  it('trims the required texts and turns a blank Messenger or WhatsApp into null', () => {
    expect(
      toContactInput({
        first_name: ' Bo ',
        last_name: 'Lee ',
        contact_no: ' 0412',
        messenger_link: '  ',
        whatsapp: '',
      }),
    ).toEqual({
      first_name: 'Bo',
      last_name: 'Lee',
      contact_no: '0412',
      messenger_link: null,
      whatsapp: null,
    })
  })

  it('keeps a Messenger link and a WhatsApp number that have text', () => {
    expect(
      toContactInput({
        first_name: 'Bo',
        last_name: 'Lee',
        contact_no: '0412',
        messenger_link: ' https://m.me/bo ',
        whatsapp: '+61 400 000 000',
      }),
    ).toMatchObject({ messenger_link: 'https://m.me/bo', whatsapp: '+61 400 000 000' })
  })
})

describe('hasContactChanges', () => {
  const initial = toContactFormValues(contact)

  it('is false for the saved values, or before the form has values', () => {
    expect(hasContactChanges(initial, { ...initial })).toBe(false)
    expect(hasContactChanges(initial, undefined)).toBe(false)
  })

  it('ignores spaces at the ends', () => {
    expect(hasContactChanges(initial, { ...initial, first_name: ' Amy ' })).toBe(false)
  })

  it('is true when a value changes', () => {
    expect(hasContactChanges(initial, { ...initial, last_name: 'Adamson' })).toBe(true)
    expect(hasContactChanges({}, { first_name: 'Amy' })).toBe(true)
  })
})
```

`src/features/clients/utils/resolveContactSelection.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { resolveContactSelection } from '@/features/clients/utils/resolveContactSelection'
import type { Contact } from '@/types/db'

function contact(id: string): Contact {
  return {
    id,
    client_id: 'c1',
    first_name: id,
    last_name: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

describe('resolveContactSelection', () => {
  const contacts = [contact('a'), contact('b')]

  it('adds when the param is new', () => {
    expect(resolveContactSelection('new', contacts)).toEqual({ mode: 'add' })
  })

  it('edits the contact with the param id', () => {
    expect(resolveContactSelection('b', contacts)).toEqual({ mode: 'edit', contact: contacts[1] })
  })

  it('falls back to the first contact for no param or an unknown id', () => {
    expect(resolveContactSelection(null, contacts)).toEqual({ mode: 'edit', contact: contacts[0] })
    expect(resolveContactSelection('zzz', contacts)).toEqual({ mode: 'edit', contact: contacts[0] })
  })

  it('is empty when the client has no contacts', () => {
    expect(resolveContactSelection(null, [])).toEqual({ mode: 'empty' })
  })
})
```

`src/features/clients/components/ClientContactSummary.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ClientContactSummary } from '@/features/clients/components/ClientContactSummary'

describe('ClientContactSummary', () => {
  it('shows a dash when there are no contacts', () => {
    render(<ClientContactSummary contacts={[]} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('shows name and number per contact, in name order, and skips a missing number', () => {
    render(
      <ClientContactSummary
        contacts={[
          { id: '2', first_name: 'Zoe', last_name: 'Young', contact_no: '0400 000 002' },
          { id: '1', first_name: 'Amy', last_name: 'Adams', contact_no: null },
        ]}
      />,
    )
    const lines = screen.getAllByText(/Amy|Zoe/).map((line) => line.textContent)
    expect(lines).toEqual(['Amy Adams', 'Zoe Young, 0400 000 002'])
  })
})
```

`src/features/clients/components/ClientContactsSection.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientContactsSection } from '@/features/clients/components/ClientContactsSection'
import type { Contact } from '@/types/db'

const useList = vi.fn()
const createContact = vi.fn()
const updateContact = vi.fn()
const deleteContact = vi.fn()
const invalidate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useList: (options: unknown) => useList(options) as unknown,
  useCreate: () => ({ mutateAsync: (args: unknown) => createContact(args) as unknown }),
  useUpdate: () => ({ mutateAsync: (args: unknown) => updateContact(args) as unknown }),
  useDelete: () => ({ mutateAsync: (args: unknown) => deleteContact(args) as unknown }),
  useInvalidate: () => (args: unknown) => invalidate(args) as unknown,
}))

const amy: Contact = {
  id: 'k1',
  client_id: 'c1',
  first_name: 'Amy',
  last_name: 'Adams',
  contact_no: '0400 000 001',
  messenger_link: null,
  whatsapp: null,
}

function load(contacts: Contact[]) {
  useList.mockReturnValue({
    result: { data: contacts },
    query: { isSuccess: true, error: null },
  })
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ClientContactsSection clientId="c1" />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  createContact.mockResolvedValue({ data: { id: 'k9' } })
  updateContact.mockResolvedValue({ data: amy })
  deleteContact.mockResolvedValue({ data: amy })
})

describe('ClientContactsSection', () => {
  it('asks for the contacts of the client', () => {
    load([])
    renderAt('/')
    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'contacts',
        filters: [{ field: 'client_id', operator: 'eq', value: 'c1' }],
      }),
    )
  })

  it('says so when the client has no contacts', () => {
    load([])
    renderAt('/')
    expect(screen.getByText('This client has no contacts yet.')).toBeInTheDocument()
  })

  it('fills the form with the first contact, and Update waits for a change', async () => {
    load([amy])
    renderAt('/')
    await waitFor(() => {
      expect(screen.getByLabelText(/First name/)).toHaveValue('Amy')
    })
    expect(screen.getByLabelText(/Contact number/)).toHaveValue('0400 000 001')
    const update = screen.getByRole('button', { name: 'Update' })
    expect(update).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Last name/), 'son')
    expect(update).toBeEnabled()
    await userEvent.click(update)
    await waitFor(() => {
      expect(updateContact).toHaveBeenCalledWith(
        expect.objectContaining({
          resource: 'contacts',
          id: 'k1',
          values: expect.objectContaining({ last_name: 'Adamson', messenger_link: null, whatsapp: null }),
        }),
      )
    })
  })

  it('adds a contact for this client', async () => {
    load([])
    renderAt('/?contact=new')
    await userEvent.type(screen.getByLabelText(/First name/), 'Bo')
    await userEvent.type(screen.getByLabelText(/Last name/), 'Lee')
    await userEvent.type(screen.getByLabelText(/Contact number/), '0412')
    await userEvent.click(screen.getByRole('button', { name: 'Create contact' }))
    await waitFor(() => {
      expect(createContact).toHaveBeenCalledWith(
        expect.objectContaining({
          resource: 'contacts',
          values: {
            first_name: 'Bo',
            last_name: 'Lee',
            contact_no: '0412',
            messenger_link: null,
            whatsapp: null,
            client_id: 'c1',
          },
        }),
      )
    })
  })

  it('deletes the chosen contact after a confirmation', async () => {
    load([amy])
    renderAt('/')
    await userEvent.click(screen.getByRole('button', { name: 'Delete contact' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(deleteContact).toHaveBeenCalledWith(
        expect.objectContaining({ resource: 'contacts', id: 'k1' }),
      )
    })
  })
})
```

**Gate:**
```bash
pnpm exec vitest run src/features/clients
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/clients
pnpm typecheck
```
**Expect:** all client tests pass both with and without env vars; typecheck clean. If a test in `ClientContactsSection.test.tsx` fails because of antd timing or label lookup only (the production code is as written), **stop and report** the failure text; do not change the production code to fit.

### Step 7: remove the Contacts screen

```bash
git rm src/features/contacts/routes.tsx \
  src/features/contacts/pages/ContactList.tsx \
  src/features/contacts/pages/ContactList.test.tsx \
  src/features/contacts/pages/ContactCreate.tsx \
  src/features/contacts/pages/ContactEdit.tsx
```

`src/app/features.ts`:
- Delete the line `import { contactsFeature } from '@/features/contacts/routes'`.
- Delete the line `  contactsFeature,`.

`src/types/db.ts`: delete the line `export type ContactRow = Contact & { clients: { name: string } | null }`.

**Gate:**
```bash
ls src/features/contacts 2>&1
rtk grep -rn "features/contacts\|ContactRow" src e2e
pnpm lint && pnpm typecheck && pnpm test
```
**Expect:** `ls` says no such directory (an empty folder left by git is fine to remove with `rmdir -p`); the grep prints nothing; lint, typecheck and vitest pass.

### Step 8: e2e

In `e2e/clients.spec.ts`. The test name stays (still true). Apply every edit.

1. **Create the client with a contact.** Find `  await textField(page, 'Name').fill(client)` (the first one, in the create step; it is the only line with exactly that text) and replace with:
   ```ts
     await textField(page, 'Name').fill(client)
     await page.getByRole('checkbox', { name: 'Add a contact now' }).check()
     await textField(page, 'First name').fill('Test')
     await textField(page, 'Last name').fill(last)
     await textField(page, 'Contact number').fill('0412 345 678')
   ```
2. **Edit and add contacts on Edit Client.** Replace the whole block from `  // Contact: create for the client, check the number is kept as entered, then rename it.` up to and including the line ``  await expect(page.getByRole('row', { name: `Test ${lastEdited}` })).toBeVisible()`` with:
   ```ts
     // Contact: the one made with the client is on its Edit page. Rename it, then add a second one.
     await page.goto(listWhere('clients', 'name', edited))
     await page.getByRole('row', { name: edited }).getByRole('button', { name: 'edit' }).click()
     await expect(textField(page, 'Last name')).toHaveValue(last)
     await textField(page, 'Last name').fill(lastEdited)
     await page.getByRole('button', { name: 'Update', exact: true }).click()
     await expect(page.getByText('Contact updated')).toBeVisible()
     await page.getByRole('button', { name: 'Add contact' }).click()
     await textField(page, 'First name').fill('Extra')
     await textField(page, 'Last name').fill(last)
     await textField(page, 'Contact number').fill('0400 000 000')
     await page.getByRole('button', { name: 'Create contact' }).click()
     await expect(page.getByText('Contact added')).toBeVisible()

     // The Clients list shows both contacts, with the number as entered.
     await page.goto(listWhere('clients', 'name', edited))
     const row = page.getByRole('row', { name: edited })
     await expect(row).toContainText(`Test ${lastEdited}, 0412 345 678`)
     await expect(row).toContainText(`Extra ${last}, 0400 000 000`)

     // The list search finds the client by a contact's last name.
     await page.goto('/clients')
     await page.getByRole('textbox', { name: 'Search clients or contacts' }).fill(lastEdited)
     await page.keyboard.press('Enter')
     await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()
   ```
3. **Drop the contacts check after the delete.** Delete these two lines at the end of the test:
   ```ts
     await page.goto(listWhere('contacts', 'last_name', lastEdited))
     await expect(page.locator('.ant-empty-description')).toHaveText('No data')
   ```
   and replace the comment `  // Delete the client: its contacts go with it.` with `  // Delete the client.` The contacts delete with the client is covered by `deleteClient.test.ts` and pgTAP (Fact 14).

If a step of this test fails only for timing (a field filled before the page loaded), add the same kind of wait the file already uses (`await expect(...).toHaveValue(...)` first). Do not weaken an assertion.

**Gate:** `pnpm db:start && pnpm exec playwright test e2e/clients.spec.ts e2e/sidebar.spec.ts`
**Expect:** both specs pass. This also proves the `contact_search` filter works through the browser. If Docker is not running, say so and skip; do not mark the step done.

### Step 9: docs

`AGENTS.md`:
- In the Layout block, find the line `                               cleaning-types, clients, companies, contacts, dashboard,` and replace with `                               cleaning-types, clients, companies, dashboard,`.
- In the Layout block, find `    contact/                   ContactMethods (the contact icons) and contactMethodList (the values), shared by Cleaning Jobs and Companies` and leave it unchanged (a different folder).
- Under "Architecture decisions", on the "Cleaning job list edits" bullet, add nothing (no new decision file).

`docs/architecture/0012-E2E-Test-Scope.md` line `- \`clients.spec.ts\` – Admin CRUD clients and contacts (uses \`listWhere\`)`: leave unchanged (still true).

**Gate:** `pnpm format:check` limited to the touched files:
```bash
pnpm exec prettier --check $(git diff --name-only --diff-filter=AM main... ; git ls-files --others --exclude-standard src e2e | tr '\n' ' ')
pnpm test:all
```
**Expect:** prettier reports no issues on the touched files (if it flags a file you wrote, run `pnpm exec prettier --write <that file>` only); `pnpm test:all` passes. Do not reformat untouched files.

## Rollback

The one schema change is an added function, so nothing needs a data fix. Before merge: `git switch main && git branch -D feat/T3C-F71-Consolidate-Clients-Contacts`, then `pnpm db:reset` to drop `contact_search` from the local database. After a merge, `git revert -m 1 <merge commit>`; a later migration `drop function public.contact_search(public.clients);` removes the function from a deployed database (add it only if asked, the function is harmless).

## Conventional commits

Branch: `feat/T3C-F71-Consolidate-Clients-Contacts`. PR title: `feat(web): consolidate Contacts into the Clients screens`.

Every commit keeps lint, typecheck and vitest green. Step 1 leaves two old pages importing from the clients feature: if `pnpm lint` fails on that import, it is fixed by commit 5 (below); squash Step 1 into commit 5 only if lint blocks commit 3.

1. `feat(db): add contact_search for the clients search`
   Stage: `supabase/migrations/0075_client_contact_search.sql`, `src/types/database.types.ts` (regenerated by `pnpm db:reset`; stage it only if it changed).
   Body: PostgREST filters a table's rows on its own columns. A computed column holding the contacts' text lets the Clients list search them.
   Footer: `Refs: T3C-F71`
2. `test(db): cover contact_search`
   Stage: `supabase/tests/database/contact_search.test.sql`.
   Footer: `Refs: T3C-F71`
3. `feat(web): add contacts to the Clients list, Edit and Create Client`
   Stage: `src/features/clients/utils/contactChannels.ts`, `contactName.ts`, `contactInput.ts`, `resolveContactSelection.ts` (all under `src/features/clients/utils/`), `src/features/clients/components/ClientContactSummary.tsx`, `ContactFields.tsx`, `ClientContactsSection.tsx`, `src/features/clients/pages/ClientList.tsx`, `ClientEdit.tsx`, `ClientCreate.tsx`, `src/types/db.ts`, plus the Step 1 moves and the two import edits in `ContactCreate.tsx` and `ContactEdit.tsx`.
   Body: a contact belongs to a client, so its list column, its search and its forms live on the client screens.
   Footer: `Refs: T3C-F71`
   Note: this commit changes `ClientListRow` and the search placeholder, so the `ClientList.test.tsx` edits of Step 6a go in the same commit to keep typecheck and vitest green.
4. `test(web): cover contacts on the client screens`
   Stage: `src/features/clients/utils/contactChannels.test.ts`, `contactName.test.ts`, `contactInput.test.ts`, `resolveContactSelection.test.ts`, `src/features/clients/components/ClientContactSummary.test.tsx`, `ClientContactsSection.test.tsx`.
   Footer: `Refs: T3C-F71`
5. `refactor(web): remove the Contacts screen`
   Stage: the deleted `src/features/contacts/` files, `src/app/features.ts`, `src/types/db.ts`.
   Footer: `Refs: T3C-F71`
6. `test(e2e): add, edit and search contacts from the client screens`
   Stage: `e2e/clients.spec.ts`.
   Footer: `Refs: T3C-F71`
7. `docs(agents): drop contacts from the feature list`
   Stage: `AGENTS.md`.
   Footer: `Refs: T3C-F71`
8. `docs(plans): add the T3C-F71 plan`
   Stage: `.claude/plans/T3C-F71-Consolidate-Clients-Contacts.md`.
   Footer: `Refs: T3C-F71`

Each message ends with the `Co-Authored-By` line. PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
