import { useInfiniteList, useList } from '@refinedev/core'
import type { SelectProps } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import type { Client } from '@/types/db'

type ClientOptionRow = Pick<Client, 'id' | 'name'>

const PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 300
const SCROLL_THRESHOLD_PX = 16

/**
 * Paginated server-side client picker for multi-select filter bars (`CleaningJobFilterBar`,
 * `InvoiceList`). Loads 25 clients per page (`id, name` only) with debounced `name` search and
 * infinite scroll, while resolving any URL-selected IDs via an `in` query so tags and filter chips
 * never render raw UUIDs or "Unknown" even when total clients exceed PostgREST's 1,000-row limit.
 */
export function useClientFilterSelect(selectedIds: readonly string[], enabled: boolean) {
  const [searchText, setSearchText] = useState('')
  const [debouncedText, setDebouncedText] = useState('')
  const [chosenLabels, setChosenLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText(searchText.trim())
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [searchText])

  const { query } = useInfiniteList<ClientOptionRow>({
    resource: 'clients',
    filters: debouncedText ? [{ field: 'name', operator: 'contains', value: debouncedText }] : [],
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { pageSize: PAGE_SIZE },
    meta: { select: 'id, name' },
    liveMode: 'off',
    queryOptions: { enabled },
  })

  const loadedItems = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  )

  const loadedLabelMap = useMemo(() => {
    const map = new Map<string, string>(Object.entries(chosenLabels))
    for (const item of loadedItems) {
      map.set(item.id, item.name)
    }
    return map
  }, [chosenLabels, loadedItems])

  const missingSelectedIds = useMemo(
    () => selectedIds.filter((id) => !loadedLabelMap.has(id)),
    [selectedIds, loadedLabelMap],
  )

  const { result: selectedResult } = useList<ClientOptionRow>({
    resource: 'clients',
    filters:
      missingSelectedIds.length > 0
        ? [{ field: 'id', operator: 'in', value: missingSelectedIds }]
        : [],
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
    queryOptions: { enabled: missingSelectedIds.length > 0 },
  })

  const labelMap = useMemo(() => {
    const map = new Map<string, string>(loadedLabelMap)
    for (const item of selectedResult.data) {
      map.set(item.id, item.name)
    }
    return map
  }, [loadedLabelMap, selectedResult.data])

  const options = useMemo(() => {
    const list = loadedItems.map((item) => ({ value: item.id, label: item.name }))
    const seen = new Set(list.map((option) => option.value))
    for (const id of selectedIds) {
      if (seen.has(id)) continue
      const label = labelMap.get(id)
      if (label !== undefined) {
        list.unshift({ value: id, label })
        seen.add(id)
      }
    }
    return list
  }, [loadedItems, selectedIds, labelMap])

  const rememberSelected = (nextIds: string[]) => {
    setChosenLabels((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of nextIds) {
        if (next[id] !== undefined) continue
        const label = labelMap.get(id)
        if (label !== undefined) {
          next[id] = label
          changed = true
        }
      }
      return changed ? next : prev
    })
  }

  const onPopupScroll: SelectProps['onPopupScroll'] = (event) => {
    const list = event.currentTarget
    const nearEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - SCROLL_THRESHOLD_PX
    if (nearEnd && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage()
    }
  }

  const onOpenChange = (open: boolean) => {
    if (!open) setSearchText('')
  }

  return {
    options,
    labelMap,
    searchValue: searchText,
    rememberSelected,
    selectProps: {
      options,
      loading: query.isFetching,
      showSearch: true,
      filterOption: false,
      searchValue: searchText,
      onSearch: setSearchText,
      onPopupScroll,
      onOpenChange,
    } satisfies SelectProps,
  }
}
