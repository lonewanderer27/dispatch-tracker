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

// Which parent companies this one works for. The form value is a list of company ids.
// The field is shown only when the company has no subcontractors of its own.
export function WorksForCompanyField({ options, hidden }: Props) {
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
    <Form.Item label="Works for companies" name="works_for_company_ids" hidden={hidden}>
      <Select
        mode="multiple"
        allowClear
        options={options}
        optionFilterProp="label"
        placeholder="None (not a subcontractor)"
        optionRender={optionRender}
        tagRender={tagRender}
      />
    </Form.Item>
  )
}
