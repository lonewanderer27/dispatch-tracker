import { useState } from 'react'
import { useCan, useDelete, useList } from '@refinedev/core'
import type { HttpError } from '@refinedev/core'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { App, Button, Flex, Select, Space, Table, Typography } from 'antd'
import type { CleanerCompanyLink, CleanerListRow, Company } from '@/types/db'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { CLEANER_SORT } from '@/shared/cleaner/cleanerOrder'
import { SearchBar } from '@/shared/search/SearchBar'
import { searchFilters, type SearchValues } from '@/shared/search/searchFilters'
import { CleanerHoursModal } from '@/features/cleaners/components/CleanerHoursModal'
import {
  findCurrentHours,
  formatHoursLabel,
  todayInTimeZone,
} from '@/features/cleaners/utils/cleanerHours'
import {
  isCompanyFilterValue,
  matchesCompanyFilter,
  NO_COMPANY,
} from '@/features/cleaners/utils/companyFilter'
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import { useUrlIdList } from '@/shared/url/useUrlIdList'

// One row per cleaner. Each company a cleaner works for is a tag, and removing the tag removes
// that link. Companies are chosen when a cleaner is created. Hours opens a modal to change
// capacity hours and effective dates. Edit and Delete act on the cleaner.
export function CleanerList() {
  // Static Modal.confirm has no antd context, so its dialog never shows. The hook uses the <AntApp> in App.tsx.
  const { modal } = App.useApp()
  // The company filter lives in the URL (?company=...), so refresh and Back keep it (T3C-F38).
  const [companyFilter, setCompanyFilter] = useUrlIdList('company', isCompanyFilterValue)
  const [hoursTarget, setHoursTarget] = useState<CleanerListRow | null>(null)
  const { timeZone } = usePreferredTimeZone()
  const todayIso = todayInTimeZone(timeZone)
  const { data: canEditHours } = useCan({ resource: 'cleaners_hours', action: 'edit' })
  const { tableProps, searchFormProps, filters } = useTable<
    CleanerListRow,
    HttpError,
    SearchValues
  >({
    resource: 'cleaners',
    syncWithLocation: true,
    pagination: { mode: 'off' },
    // A new search replaces the old one, so an empty search clears the filter.
    filters: { defaultBehavior: 'replace' },
    onSearch: (values: SearchValues) =>
      searchFilters(values.q, ['first_name', 'middle_name', 'last_name']),
    meta: {
      select:
        '*, company_cleaners(id, company_id, created_at, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
    },
    sorters: { initial: [...CLEANER_SORT] },
  })
  const { result: companies } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    sorters: [{ field: 'name', order: 'asc' }],
    liveMode: 'off',
  })
  const { mutate: removeLink } = useDelete()

  const filterOptions = [
    { label: 'No company', value: NO_COMPANY },
    ...companies.data.map((company) => ({ label: company.name, value: company.id })),
  ]
  const rows = (tableProps.dataSource ?? []).filter((cleaner) =>
    matchesCompanyFilter(cleaner, companyFilter),
  )

  const confirmRemove = (link: CleanerCompanyLink, cleanerName: string) => {
    modal.confirm({
      title: `Remove ${cleanerName} from ${link.companies?.name ?? 'this company'}?`,
      okText: 'Remove',
      okButtonProps: { danger: true },
      onOk: () => {
        removeLink({ resource: 'company_cleaners', id: link.id, invalidates: ['all'] })
      },
    })
  }

  return (
    <List headerButtons={() => <CreateButton resource="cleaners" />}>
      <Space align="start" wrap>
        <SearchBar formProps={searchFormProps} filters={filters} placeholder="Search cleaners" />
        <Select
          mode="multiple"
          allowClear
          placeholder="Filter by company"
          style={{ minWidth: 320 }}
          value={companyFilter}
          onChange={setCompanyFilter}
          options={filterOptions}
        />
      </Space>
      <Table {...tableProps} size="small" dataSource={rows} pagination={false} rowKey="id">
        <Table.Column<CleanerListRow>
          title="Name"
          render={(_, record) =>
            [record.first_name, record.middle_name, record.last_name].filter(Boolean).join(' ')
          }
        />
        <Table.Column<CleanerListRow>
          title="Companies"
          render={(_, record) => {
            const name = [record.first_name, record.last_name].join(' ')
            if (record.company_cleaners.length === 0) {
              return <Typography.Text type="secondary">No company</Typography.Text>
            }
            return (
              <Flex vertical gap={4}>
                {record.company_cleaners.map((link) => (
                  <Flex key={link.id} align="center" gap={6} wrap>
                    <CompanyTag
                      company={link.companies}
                      closable
                      onClose={(event) => {
                        event.preventDefault()
                        confirmRemove(link, name)
                      }}
                    />
                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 12 }}
                      title={formatSchedule(link.created_at, timeZone)}
                    >
                      Started {formatDate(link.created_at, timeZone)}
                    </Typography.Text>
                  </Flex>
                ))}
              </Flex>
            )
          }}
        />
        <Table.Column<CleanerListRow>
          title="Hours"
          render={(_, record) => {
            const current = findCurrentHours(record.cleaners_hours, todayIso)
            const label = current
              ? formatHoursLabel(current.hours)
              : canEditHours?.can
                ? 'Set hours'
                : 'Not set'
            return (
              <Button
                type="link"
                size="small"
                style={{ paddingInline: 0 }}
                disabled={!canEditHours?.can}
                onClick={() => {
                  setHoursTarget(record)
                }}
              >
                {label}
              </Button>
            )
          }}
        />
        <Table.Column<CleanerListRow>
          title="Actions"
          render={(_, record) => (
            <Space>
              <EditButton hideText size="small" resource="cleaners" recordItemId={record.id} />
              <DeleteButton hideText size="small" resource="cleaners" recordItemId={record.id} />
            </Space>
          )}
        />
      </Table>
      {hoursTarget && (
        <CleanerHoursModal
          key={hoursTarget.id}
          cleaner={hoursTarget}
          todayIso={todayIso}
          onClose={() => {
            setHoursTarget(null)
          }}
        />
      )}
    </List>
  )
}
