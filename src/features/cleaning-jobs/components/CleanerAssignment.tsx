import { useList } from '@refinedev/core'
import { Grid, Tag, Transfer } from 'antd'
import { PreferredStar } from '@/features/cleaning-jobs/components/PreferredStar'
import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'
import './CleanerAssignment.css'

interface Props {
  /** The ids of the assigned cleaners. Form.Item passes this in. */
  value?: string[]
  onChange?: (value: string[]) => void
  /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
  companyId?: string
  /** The chosen client. Their preferred cleaners who work for the company are listed first and tagged. */
  clientId?: string
  /**
   * The cleaners already on the job (edit screen). One of them who does not work for the company
   * any more is still listed under Assigned, tagged and locked: they cannot be removed.
   */
  keptCleaners?: Cleaner[]
}

/** A company_cleaners row with the cleaner it links to. */
interface CompanyCleanerLink {
  cleaner_id: string
  cleaners: Cleaner | null
}

/**
 * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
 * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
 * the form value. Search narrows a list by name; filters by availability or skill come in a later
 * ticket.
 */
export function CleanerAssignment({
  value = [],
  onChange,
  companyId,
  clientId,
  keptCleaners = [],
}: Props) {
  // Below md the two lists stack vertically: side by side they overflow a phone-width screen.
  const screens = Grid.useBreakpoint()
  const stacked = !screens.md
  // The chosen company's cleaners: its company_cleaners links, each with the cleaner embedded.
  // Loaded once (no paging); search runs in the browser. Nothing is loaded until a company is chosen.
  const { result, query } = useList<CompanyCleanerLink>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(companyId) },
  })
  const cleaners = companyId
    ? result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])).sort(compareCleaners)
    : []
  // The client's preferred cleaners come first; each group keeps the usual name order.
  const preferredIds = usePreferredCleanerIds(clientId)
  const ordered = [
    ...cleaners.filter((cleaner) => preferredIds.has(cleaner.id)),
    ...cleaners.filter((cleaner) => !preferredIds.has(cleaner.id)),
  ]
  // A cleaner on the job who is not in the company's list any more: shown, but locked.
  const listedIds = new Set(cleaners.map((cleaner) => cleaner.id))
  const locked = companyId
    ? keptCleaners.filter((cleaner) => !listedIds.has(cleaner.id)).sort(compareCleaners)
    : []
  const dataSource = [
    ...ordered.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: preferredIds.has(cleaner.id),
      locked: false,
    })),
    ...locked.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: false,
      locked: true,
    })),
  ]

  return (
    <Transfer
      className={stacked ? 'cleaner-transfer-stacked' : undefined}
      dataSource={dataSource.map((item) => ({ ...item, disabled: item.locked }))}
      targetKeys={value}
      onChange={(nextTargetKeys) => {
        onChange?.(nextTargetKeys.map(String))
      }}
      showSearch
      filterOption={(input, item) => item.title.toLowerCase().includes(input.trim().toLowerCase())}
      render={(item) => (
        <span className="cleaner-transfer-item">
          <span>
            {item.title}
            {item.locked ? (
              <Tag style={{ marginInlineStart: 8 }}>No longer with the company</Tag>
            ) : null}
          </span>
          {item.locked ? null : (
            <PreferredStar clientId={clientId} cleanerId={item.key} preferred={item.preferred} />
          )}
        </span>
      )}
      titles={['Available', 'Assigned']}
      operations={['Add', 'Remove']}
      listStyle={{ width: '100%', minHeight: 280 }}
      locale={{
        searchPlaceholder: 'Search cleaners',
        notFoundContent: [
          !companyId
            ? 'Choose a company first'
            : query.isLoading
              ? 'Loading cleaners…'
              : 'No cleaners work for this company',
          'No cleaners assigned yet',
        ],
      }}
    />
  )
}
