import { useMemo } from 'react'
import { Flex, Typography } from 'antd'
import { ContactMethods } from '@/shared/contact/ContactMethods'
import { contactFullName } from '@/features/clients/utils/contactName'
import type { ClientListContact } from '@/types/db'

interface Props {
  clientName: string
  contacts: ClientListContact[]
}

/**
 * A client's contacts in name order. Each shows its name only when it differs from the client's name,
 * then its phone, WhatsApp and Messenger the way the Company column does. No contacts shows a dash.
 */
export function ClientContactDetails({ clientName, contacts }: Props) {
  const sorted = useMemo(
    () =>
      [...contacts].sort(
        (a, b) =>
          (a.last_name ?? '').localeCompare(b.last_name ?? '') ||
          a.first_name.localeCompare(b.first_name),
      ),
    [contacts],
  )
  if (sorted.length === 0) return <>-</>
  const client = clientName.trim()
  return (
    <Flex vertical gap={8}>
      {sorted.map((contact) => {
        const name = contactFullName(contact)
        return (
          <Flex key={contact.id} vertical gap={2}>
            {name !== client ? <Typography.Text strong>{name}</Typography.Text> : null}
            <ContactMethods methods={contact} />
          </Flex>
        )
      })}
    </Flex>
  )
}
