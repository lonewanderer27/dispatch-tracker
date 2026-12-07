import { PlusOutlined } from '@ant-design/icons'
import { Button, Divider } from 'antd'
import type { MouseEvent, ReactNode } from 'react'

// A mouse press on a button inside a dropdown would move focus out of the search box and close the
// Select before the click lands. Stopping the press keeps focus where it is.
function keepFocus(event: MouseEvent<HTMLElement>) {
  event.preventDefault()
}

/** A dropdown footer with one "add new" button under the list. */
export function addFooter(label: string, onAdd: () => void) {
  return (menu: ReactNode) => (
    <>
      {menu}
      <Divider style={{ margin: '4px 0' }} />
      <Button type="link" icon={<PlusOutlined />} onMouseDown={keepFocus} onClick={onAdd}>
        {label}
      </Button>
    </>
  )
}
