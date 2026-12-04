import { Tooltip, Typography } from 'antd'
import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

interface Props {
  address: string | null | undefined
}

/**
 * A property address that opens in Google Maps in a new tab. It looks like a link (link colour,
 * always underlined) so people can tell it is clickable. With no address it shows "No address" as
 * plain muted text.
 */
export function AddressLink({ address }: Props) {
  const href = googleMapsSearchUrl(address)
  if (!href || !address) return <Typography.Text type="secondary">No address</Typography.Text>
  return (
    <Tooltip title="Click to view in Google Maps">
      <Typography.Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        underline
        aria-label={`Open ${address} in Google Maps`}
        onClick={(event) => {
          // Opening the map must never also trigger a row action.
          event.stopPropagation()
        }}
      >
        {address}
      </Typography.Link>
    </Tooltip>
  )
}
