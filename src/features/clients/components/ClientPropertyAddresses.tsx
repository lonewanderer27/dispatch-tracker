import { Flex, Typography } from 'antd'
import { AddressLink } from '@/shared/maps/AddressLink'
import type { ClientProperty } from '@/types/db'

interface Props {
  /** The properties of one client. */
  properties: ClientProperty[]
  /** False while they are loading, so "No properties" is not shown for a moment first. */
  isLoaded: boolean
}

/** The one-line addresses of a client's properties, one per line, each linking to Google Maps. */
export function ClientPropertyAddresses({ properties, isLoaded }: Props) {
  if (!isLoaded) return null
  if (properties.length === 0)
    return <Typography.Text type="secondary">No properties</Typography.Text>
  return (
    <Flex vertical gap={2}>
      {properties.map((property) => (
        <AddressLink key={property.id} address={property.summary_address} />
      ))}
    </Flex>
  )
}
