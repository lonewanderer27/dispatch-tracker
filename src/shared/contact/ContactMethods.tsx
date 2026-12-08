import type { ReactElement } from 'react'
import { PhoneOutlined } from '@ant-design/icons'
import { Typography } from 'antd'
import { TbBrandMessenger, TbBrandWhatsapp } from 'react-icons/tb'
import {
  contactMethodEntries,
  groupContactMethods,
  type ContactMethodKind,
  type ContactMethodValues,
} from '@/shared/contact/contactMethodList'

// One outline icon per way to reach the contact. The label is the icon's accessible name and hover
// text. The phone is Ant Design's outlined icon; WhatsApp and Messenger are the outline (Tabler)
// brand icons, so the three share one style.
const ICONS: Record<ContactMethodKind, () => ReactElement> = {
  number: () => <PhoneOutlined aria-label="Contact number" title="Contact number" />,
  whatsapp: () => <TbBrandWhatsapp aria-label="WhatsApp" title="WhatsApp" />,
  messenger: () => <TbBrandMessenger aria-label="Messenger" title="Messenger" />,
}

/**
 * The Contact cell of the cleaning jobs list. One line per distinct value: the icons of the methods
 * that share it come first, then the value once. So a number that is also the WhatsApp number shows
 * as one line with two icons. A web address value is a link that opens in a new tab.
 */
export function ContactMethods({ methods }: { methods: ContactMethodValues }) {
  const entries = contactMethodEntries(methods)
  // No way to reach the company or person: say so, rather than leave the cell blank.
  if (entries.length === 0) {
    return <Typography.Text type="secondary">No contact details</Typography.Text>
  }
  return (
    <>
      {groupContactMethods(entries).map(({ kinds, value }) => (
        <div
          key={value}
          style={{ display: 'flex', alignItems: 'center', gap: 6, overflowWrap: 'anywhere' }}
        >
          <span style={{ flexShrink: 0, display: 'inline-flex', gap: 4 }}>
            {kinds.map((kind) => (
              <span key={kind} style={{ display: 'inline-flex' }}>
                {ICONS[kind]()}
              </span>
            ))}
          </span>
          {/^https?:\/\//i.test(value) ? (
            <a href={value} target="_blank" rel="noreferrer">
              {value}
            </a>
          ) : (
            <span>{value}</span>
          )}
        </div>
      ))}
    </>
  )
}
