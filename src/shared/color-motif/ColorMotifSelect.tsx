import { Select } from 'antd'
import {
  COLOR_MOTIF_LABELS,
  COLOR_MOTIFS,
  toColorMotif,
  type ColorMotif,
} from '@/shared/color-motif/colorMotif'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'

// Form.Item passes id, value and onChange; the id ties the select to the item's "Color" label.
interface Props {
  id?: string
  value?: string | null
  onChange?: (value: ColorMotif) => void
  /** Fill the width of its column instead of the default 240px cap. */
  block?: boolean
}

// Each option is the pill itself, so the admin sees the colour and its name together.
const OPTIONS = COLOR_MOTIFS.map((motif) => ({
  value: motif,
  label: <ColorMotifTag motif={motif}>{COLOR_MOTIF_LABELS[motif]}</ColorMotifTag>,
}))

export function ColorMotifSelect({ id, value, onChange, block = false }: Props) {
  return (
    <Select<ColorMotif>
      id={id}
      // Before the record loads the value is undefined; show nothing rather than a guess.
      value={value === undefined ? undefined : toColorMotif(value)}
      onChange={onChange}
      options={OPTIONS}
      // Twelve options: render them all (no virtual list), so every pill is in the page at once.
      virtual={false}
      style={block ? { width: '100%' } : { maxWidth: 240 }}
    />
  )
}
