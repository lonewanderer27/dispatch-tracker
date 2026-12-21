import { useMemo, useState } from 'react'
import { useCan, useInvalidate, useList } from '@refinedev/core'
import { DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { Flex, Select, Space, Table, Tag, Typography, message } from 'antd'
import type { CompanyListRow, CompanySubcontractor } from '@/types/db'
import { setDefaultCompany } from '@/features/companies/api/setDefaultCompany'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { ContactMethods } from '@/shared/contact/ContactMethods'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { supabase } from '@/shared/supabase'

const NOT_SET = <Typography.Text type="secondary">Not set</Typography.Text>
const NONE = <Typography.Text type="secondary">None</Typography.Text>

// Every company is loaded alongside company_subcontractors so Works for and Sub-contractors
// show every many-to-many link cleanly without duplicating rows. Admin/Super Admin can switch
// the single default company from the dropdown above the table.
export function CompanyList() {
  const invalidate = useInvalidate()
  const { data: canEdit } = useCan({ resource: 'companies', action: 'edit' })
  const [switchingDefault, setSwitchingDefault] = useState(false)

  const { tableProps } = useTable<CompanyListRow>({
    syncWithLocation: true,
    pagination: { mode: 'off' },
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
    meta: { select: '*, company_billing_details(*)' },
  })
  const { result: linksResult } = useList<CompanySubcontractor>({
    resource: 'company_subcontractors',
    pagination: { mode: 'off' },
  })

  const companies = useMemo(() => tableProps.dataSource ?? [], [tableProps.dataSource])
  const defaultCompany = useMemo(
    () => companies.find((company) => company.default),
    [companies],
  )

  const handleDefaultChange = async (companyId: string) => {
    if (companyId === defaultCompany?.id) return
    setSwitchingDefault(true)
    try {
      await setDefaultCompany(supabase, companyId)
      await invalidate({ resource: 'companies', invalidates: ['all'] })
      void message.success('Default company updated')
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Update failed'
      void message.error(`Could not switch default company: ${reason}`)
    } finally {
      setSwitchingDefault(false)
    }
  }

  const { parentsBySubId, subsByParentId } = useMemo(() => {
    const byId = new Map(companies.map((c) => [c.id, c]))
    const parents = new Map<string, CompanyListRow[]>()
    const subs = new Map<string, CompanyListRow[]>()
    for (const link of linksResult.data) {
      const parent = byId.get(link.company_id)
      const sub = byId.get(link.subcontractor_id)
      if (parent && sub) {
        const parentList = parents.get(sub.id) ?? []
        parentList.push(parent)
        parents.set(sub.id, parentList)

        const subList = subs.get(parent.id) ?? []
        subList.push(sub)
        subs.set(parent.id, subList)
      }
    }
    for (const list of parents.values()) list.sort((a, b) => a.name.localeCompare(b.name))
    for (const list of subs.values()) list.sort((a, b) => a.name.localeCompare(b.name))
    return { parentsBySubId: parents, subsByParentId: subs }
  }, [companies, linksResult.data])

  return (
    <List>
      <Flex align="center" gap={8} wrap style={{ marginBottom: 16 }}>
        <Typography.Text strong>Default company:</Typography.Text>
        <Select
          aria-label="Default company"
          style={{ minWidth: 220 }}
          placeholder="Pick default company"
          value={defaultCompany?.id}
          disabled={canEdit?.can !== true || switchingDefault}
          loading={switchingDefault}
          options={companies.map((company) => ({ value: company.id, label: company.name }))}
          onChange={(companyId: string) => {
            void handleDefaultChange(companyId)
          }}
        />
      </Flex>
      <Table<CompanyListRow> {...tableProps} size="small" rowKey="id" scroll={{ x: 'max-content' }}>
        <Table.Column<CompanyListRow>
          dataIndex="name"
          title="Name"
          fixed="left"
          sorter
          render={(_, record) => <CompanyTag company={record} />}
        />
        <Table.Column<CompanyListRow>
          key="default"
          title="Default"
          render={(_, record) => (record.default ? <Tag color="gold">Default</Tag> : 'No')}
        />
        <Table.Column<CompanyListRow>
          key="subcontractor"
          title="Subcontractor"
          render={(_, record) =>
            (parentsBySubId.get(record.id)?.length ?? 0) > 0 ? 'Yes' : 'No'
          }
        />
        <Table.Column<CompanyListRow>
          key="works_for"
          title="Works for"
          render={(_, record) => {
            const parents = parentsBySubId.get(record.id) ?? []
            if (parents.length === 0) return NONE
            return (
              <Space direction="vertical" size={4}>
                {parents.map((parent) => (
                  <CompanyTag key={parent.id} company={parent} />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CompanyListRow>
          key="subcontractors"
          title="Sub-contractors"
          render={(_, record) => {
            const subs = subsByParentId.get(record.id) ?? []
            if (subs.length === 0) return NONE
            return (
              <Space size={[4, 4]} wrap>
                {subs.map((sub) => (
                  <CompanyTag key={sub.id} company={sub} />
                ))}
              </Space>
            )
          }}
        />
        <Table.Column<CompanyListRow>
          key="email"
          title="Email"
          render={(_, record) => record.email ?? NOT_SET}
        />
        <Table.Column<CompanyListRow>
          key="invoice_email"
          title="Invoice"
          render={(_, record) => record.company_billing_details?.invoice_email ?? NOT_SET}
        />
        <Table.Column<CompanyListRow>
          key="address"
          title="Address"
          render={(_, record) => (
            <AddressLink address={billingAddressSummary(record.company_billing_details)} />
          )}
        />
        <Table.Column<CompanyListRow>
          key="contact"
          title="Contact"
          render={(_, record) => <ContactMethods methods={record} />}
        />
        <Table.Column<CompanyListRow>
          key="gst_percent"
          title="GST"
          render={(_, record) => {
            const gst = record.company_billing_details?.gst_percent
            return gst == null ? NOT_SET : `${String(gst)}%`
          }}
        />
        <Table.Column<CompanyListRow>
          title="Actions"
          fixed="right"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" recordItemId={record.id} />
              <DeleteButton hideText size="small" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
    </List>
  )
}
