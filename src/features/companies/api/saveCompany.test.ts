import { describe, expect, it, vi } from 'vitest'
import { saveCompany, type SaveCompanyInput } from '@/features/companies/api/saveCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

function fakeClient(result: { data: string | null; error: { message: string } | null }) {
  const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<typeof result>>(() =>
    Promise.resolve(result),
  )
  return { client: { rpc } as unknown as AppSupabaseClient, rpc }
}

const CONTACT = {
  email: 'hello@tidyteam.example',
  contact_no: '+1 780 555 0201',
  messenger_link: null,
  whatsapp: null,
}

const BILLING = {
  name: null as string | null,
  invoice_email: 'accounts@tidyteam.example',
  gst_percent: 10,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
}

const EDIT: SaveCompanyInput = {
  companyId: 'c1',
  name: 'Edited Co',
  colorMotif: 'red',
  worksForCompanyIds: null,
  contact: CONTACT,
  billing: BILLING,
  subcontractorIds: ['b', 'a'],
}

describe('saveCompany', () => {
  it('calls save_company once with every field, and returns the company id', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await expect(saveCompany(client, EDIT)).resolves.toBe('c1')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('save_company', {
      p_company_id: 'c1',
      p_name: 'Edited Co',
      p_color_motif: 'red',
      p_email: 'hello@tidyteam.example',
      p_contact_no: '+1 780 555 0201',
      p_invoice_email: 'accounts@tidyteam.example',
      p_gst_percent: 10,
      p_address_line_1: '100 Sample Avenue NW',
      p_city: 'Edmonton',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0A1',
      p_country_code: 'CA',
      p_subcontractor_ids: ['b', 'a'],
    })
  })

  it('leaves out empty optional values and null lists, so the database default applies', async () => {
    const { client, rpc } = fakeClient({ data: 'new-id', error: null })
    await saveCompany(client, { ...EDIT, companyId: null, subcontractorIds: null })
    const args: Record<string, unknown> = rpc.mock.calls[0]?.[1] ?? {}
    expect(args.p_company_id).toBeUndefined()
    expect(args.p_works_for_company_ids).toBeUndefined()
    expect(args.p_subcontractor_ids).toBeUndefined()
    expect(args.p_billing_name).toBeUndefined()
    expect(args.p_address_line_2).toBeUndefined()
    expect(args.p_messenger_link).toBeUndefined()
    expect(args.p_whatsapp).toBeUndefined()
  })

  it('sends p_billing_name when billing.name is set', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await saveCompany(client, { ...EDIT, billing: { ...BILLING, name: 'Legal Co Inc.' } })
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_billing_name: 'Legal Co Inc.' })
  })

  it('sends works-for parent company ids when picked', async () => {
    const { client, rpc } = fakeClient({ data: 'c1', error: null })
    await saveCompany(client, {
      ...EDIT,
      worksForCompanyIds: ['p1', 'p2'],
      subcontractorIds: null,
    })
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_works_for_company_ids: ['p1', 'p2'] })
  })

  it('throws the database message when the save is refused', async () => {
    const { client } = fakeClient({
      data: null,
      error: { message: 'A company cannot be its own subcontractor' },
    })
    await expect(saveCompany(client, EDIT)).rejects.toThrow(
      'A company cannot be its own subcontractor',
    )
  })
})
