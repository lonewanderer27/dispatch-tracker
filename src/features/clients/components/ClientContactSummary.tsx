import { useMemo } from 'react'
import { Flex } from 'antd'
import { contactFullName } from '@/features/clients/utils/contactName'
import type { ClientListContact } from '@/types/db'

interface Props {
  contacts: ClientListContact[]
}

/** A client's contacts, one per line as "Name, number", in name order. No contacts shows a dash. */
export function ClientContactSummary({ contacts }: Props) {
  const lines = useMemo(
    () =>
      [...contacts]
        .sort(
          (a, b) =>
            (a.last_name ?? '').localeCompare(b.last_name ?? '') ||
            a.first_name.localeCompare(b.first_name),
        )
        .map((contact) => ({
          id: contact.id,
          text: [contactFullName(contact), contact.contact_no?.trim() ?? '']
            .filter((part) => part !== '')
            .join(', '),
        })),
    [contacts],
  )
  if (lines.length === 0) return <>-</>
  return (
    <Flex vertical gap={2}>
      {lines.map((line) => (
        <span key={line.id}>{line.text}</span>
      ))}
    </Flex>
  )
}
