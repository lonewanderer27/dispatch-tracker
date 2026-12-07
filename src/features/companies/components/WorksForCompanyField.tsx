import { useSelect } from '@refinedev/antd'
import type { CrudFilters } from '@refinedev/core'
import { useCallback, useMemo } from 'react'
import { Form, Select } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { Company } from '@/types/db'

interface Props {
  /** The company being edited. It is never offered as its own parent. */
  excludeId?: string
  /** The parent as saved, so its name shows even if it is not in the offered list. */
  savedParentId?: string | null
  /** Hides the field (it stays in the form and keeps its value). */
  hidden?: boolean
}

// Which company this one works for. Only companies that are not subcontractors themselves are
// offered, so no loop can be made from the form. Clearing it makes the company a direct one.
export function WorksForCompanyField({ excludeId, savedParentId, hidden }: Props) {
  const filters: CrudFilters = [{ field: 'works_for_company_id', operator: 'null', value: null }]
  if (excludeId) filters.push({ field: 'id', operator: 'ne', value: excludeId })

  // The page's form already watches the companies resource live; a second live subscription throws.
  const { selectProps, query } = useSelect<Company>({
    resource: 'companies',
    liveMode: 'off',
    optionLabel: 'name',
    optionValue: 'id',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
    filters,
    defaultValue: savedParentId ?? undefined,
  })
  // Memoised: antd's dropdown re-renders on every new render-prop, so inline functions loop.
  const companies = query.data?.data
  const motifById = useMemo(
    () => new Map((companies ?? []).map((company) => [company.id, company.color_motif])),
    [companies],
  )
  const labelRender = useCallback(
    ({ value, label }: { value?: unknown; label?: unknown }) => (
      <ColorMotifTag motif={motifById.get(String(value))}>{String(label)}</ColorMotifTag>
    ),
    [motifById],
  )
  const optionRender = useCallback(
    (option: { value?: unknown; label?: unknown }) => (
      <ColorMotifTag motif={motifById.get(String(option.value))}>
        {String(option.label)}
      </ColorMotifTag>
    ),
    [motifById],
  )

  return (
    <Form.Item
      label="Works for company"
      name="works_for_company_id"
      hidden={hidden}
      // A cleared Select gives undefined, and Refine drops undefined, so the column would stay set.
      normalize={(value: string | undefined) => value ?? null}
    >
      <Select
        {...selectProps}
        allowClear
        placeholder="None (not a subcontractor)"
        labelRender={labelRender}
        optionRender={optionRender}
      />
    </Form.Item>
  )
}
