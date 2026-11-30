import { useEffect } from 'react'
import { Form, Input } from 'antd'
import type { FormProps } from 'antd'
import type { CrudFilters } from '@refinedev/core'
import { searchText, type SearchValues } from '@/shared/search/searchFilters'

// The search box above a list table. Pass `searchFormProps` from Refine's `useTable`; its
// `onSearch` option decides how the text becomes filters. Pass the table's `filters` as well: they
// stay in the URL across a reload, and the box puts the words back so the page looks as it was left.
export function SearchBar({
  formProps,
  filters,
  placeholder,
}: {
  formProps?: FormProps
  filters?: CrudFilters
  placeholder: string
}) {
  const text = searchText(filters)
  const form = formProps?.form

  // Keyed on the filters, not on every render, so a half-typed word is not overwritten.
  useEffect(() => {
    form?.setFieldValue('q', text)
  }, [form, text])

  return (
    <Form
      {...formProps}
      layout="inline"
      style={{ marginBottom: 16 }}
      // Emptying the box (the clear button or backspace) shows every row again without Enter.
      onValuesChange={(changed: SearchValues, all: SearchValues) => {
        if (changed.q === '') form?.submit()
        formProps?.onValuesChange?.(changed, all)
      }}
    >
      <Form.Item name="q">
        <Input
          allowClear
          aria-label={placeholder}
          placeholder={placeholder}
          style={{ width: 320 }}
        />
      </Form.Item>
    </Form>
  )
}
