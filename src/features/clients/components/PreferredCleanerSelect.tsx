import { useMemo } from 'react'
import { Select } from 'antd'
import { useCompanyCleaners } from '@/features/clients/hooks/useCompanyCleaners'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import type { Cleaner } from '@/types/db'

interface Props {
  /** The ids of the chosen preferred cleaners. Form.Item passes this in. */
  value?: string[]
  onChange?: (value: string[]) => void
  /** The chosen company. Nobody is offered until one is chosen. */
  companyId?: string
  /** Saved cleaners that are still chosen, kept as options even when they are not in the company. */
  keptCleaners?: Cleaner[]
}

/**
 * A multi-select of a client's preferred cleaners. Only the cleaners who work for the chosen
 * company are offered. A chosen cleaner from `keptCleaners` stays listed, so its tag shows a name.
 */
export function PreferredCleanerSelect({ value, onChange, companyId, keptCleaners = [] }: Props) {
  const { cleaners: companyCleaners } = useCompanyCleaners(companyId)
  const chosen = useMemo(() => value ?? [], [value])
  const options = useMemo(() => {
    const offered = new Map(companyCleaners.map((cleaner) => [cleaner.id, cleaner]))
    for (const cleaner of keptCleaners) {
      if (chosen.includes(cleaner.id) && !offered.has(cleaner.id)) {
        offered.set(cleaner.id, cleaner)
      }
    }
    return [...offered.values()].map((cleaner) => ({
      value: cleaner.id,
      label: cleanerLabel(cleaner),
    }))
  }, [companyCleaners, keptCleaners, chosen])

  return (
    <Select
      mode="multiple"
      allowClear
      disabled={!companyId}
      placeholder={companyId ? 'Choose cleaners' : 'Choose a company first'}
      options={options}
      optionFilterProp="label"
      value={chosen}
      onChange={onChange}
    />
  )
}
