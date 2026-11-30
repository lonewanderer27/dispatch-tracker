import { Form, Input } from 'antd'
import type { FormProps } from 'antd'
import type { SearchValues } from '@/shared/search/searchFilters'

// The search box above a list table. Pass `searchFormProps` from Refine's `useTable`; its
// `onSearch` option decides how the text becomes filters.
export function SearchBar({
  formProps,
  placeholder,
}: {
  formProps: FormProps
  placeholder: string
}) {
  return (
    <Form
      {...formProps}
      layout="inline"
      style={{ marginBottom: 16 }}
      // Emptying the box (the clear button or backspace) shows every row again without Enter.
      onValuesChange={(changed: SearchValues, all: SearchValues) => {
        if (changed.q === '') formProps.form?.submit()
        formProps.onValuesChange?.(changed, all)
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
