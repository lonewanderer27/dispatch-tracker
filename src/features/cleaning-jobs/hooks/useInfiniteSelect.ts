import { useInfiniteList, type CrudFilters, type CrudSorting } from '@refinedev/core'
import type { SelectProps } from 'antd'
import { useEffect, useMemo, useState } from 'react'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300
/** Load the next page when the list is within this many pixels of its end. */
const SCROLL_THRESHOLD_PX = 16

interface Options<T extends { id: string }> {
  resource: string
  /** Always applied, for example the company that limits the client list. */
  permanentFilters: CrudFilters
  sorters: CrudSorting
  /** The text shown for a record. Must be a stable function (defined at module level). */
  label: (item: T) => string
  /** Filters for the text typed in the search box. Return [] when the text is empty. */
  searchFilters: (text: string) => CrudFilters
  /** The id held by the form. Its label still shows if the loaded list does not include it. */
  selectedId: string | undefined
  enabled: boolean
}

/**
 * A searchable select that loads records a page at a time. The next page loads when the user
 * scrolls to the end of the list. Typed text is sent to the server, and the list goes back to
 * the full set when the dropdown closes.
 */
export function useInfiniteSelect<T extends { id: string }>(options: Options<T>) {
  const { resource, permanentFilters, sorters, label, searchFilters, selectedId, enabled } = options

  const [searchText, setSearchText] = useState('')
  const [debouncedText, setDebouncedText] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText(searchText)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [searchText])

  const { query } = useInfiniteList<T>({
    resource,
    filters: [...permanentFilters, ...searchFilters(debouncedText)],
    sorters,
    pagination: { pageSize: PAGE_SIZE },
    queryOptions: { enabled },
  })

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data])

  // The record the user just picked. Kept so its label still shows when a search hides it.
  const [chosen, setChosen] = useState<{ id: string; text: string } | null>(null)

  const selectOptions = useMemo(() => {
    const list = items.map((item) => ({ value: item.id, label: label(item) }))
    if (
      selectedId &&
      chosen?.id === selectedId &&
      !list.some((option) => option.value === selectedId)
    ) {
      list.unshift({ value: selectedId, label: chosen.text })
    }
    return list
  }, [items, label, selectedId, chosen])

  const onChange: SelectProps['onChange'] = (value) => {
    const item = items.find((candidate) => candidate.id === value)
    setChosen(item ? { id: item.id, text: label(item) } : null)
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
    selectProps: {
      options: selectOptions,
      loading: query.isFetching,
      showSearch: true,
      filterOption: false,
      searchValue: searchText,
      onSearch: setSearchText,
      onChange,
      onPopupScroll,
      onOpenChange,
    } satisfies SelectProps,
  }
}
