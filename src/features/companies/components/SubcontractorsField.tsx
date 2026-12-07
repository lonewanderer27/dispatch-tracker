import { useCallback, useMemo } from 'react'
import { Form, Select, type SelectProps } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'

interface Option {
  label: string
  value: string
  /** The company's colour, so its tag is shown in its own colour. */
  motif: string | null
}

interface Props {
  options: Option[]
  /** Hides the field (it stays in the form and keeps its value). */
  hidden?: boolean
}

// The companies that work for the one being edited. The form value is a list of company ids.
// The field is shown only when the company can have subcontractors (the page hides it otherwise).
export function SubcontractorsField({ options, hidden }: Props) {
  // Memoised: antd's dropdown re-renders on every new render-prop, so inline functions loop.
  const motifById = useMemo(
    () => new Map(options.map((option) => [option.value, option.motif])),
    [options],
  )
  const optionRender = useCallback(
    (option: { value?: unknown; label?: unknown }) => (
      <ColorMotifTag motif={motifById.get(String(option.value))}>
        {String(option.label)}
      </ColorMotifTag>
    ),
    [motifById],
  )
  const tagRender = useCallback(
    ({ label, value, closable, onClose }: Parameters<NonNullable<SelectProps['tagRender']>>[0]) => (
      <ColorMotifTag
        motif={motifById.get(String(value))}
        closable={closable}
        onClose={onClose}
        onMouseDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {label}
      </ColorMotifTag>
    ),
    [motifById],
  )
  return (
    <Form.Item label="Sub-contractors" name="subcontractor_ids" hidden={hidden}>
      <Select
        mode="multiple"
        allowClear
        options={options}
        optionFilterProp="label"
        placeholder="No subcontractors"
        optionRender={optionRender}
        tagRender={tagRender}
      />
    </Form.Item>
  )
}
