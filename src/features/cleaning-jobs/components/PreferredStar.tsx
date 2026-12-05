import { StarOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import { Button, message, Tooltip } from 'antd'
import './PreferredStar.css'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import { useSetClientPreferredCleaner } from '@/features/cleaning-jobs/hooks/useSetClientPreferredCleaner'

interface Props {
  clientId?: string
  cleanerId: string
  preferred: boolean
}

/**
 * The star at the end of a cleaner's row. Filled (blue) when the cleaner is preferred for the
 * client: always visible, and for a user who may delete preferred cleaners a click removes the
 * mark. Otherwise an outline star, shown on hover, for a user who may create them: a click marks
 * the cleaner as preferred. Nothing is clickable without a client.
 */
export function PreferredStar({ clientId, cleanerId, preferred }: Props) {
  const { data: canCreate } = useCan({ resource: 'preferred_cleaners', action: 'create' })
  const { data: canDelete } = useCan({ resource: 'preferred_cleaners', action: 'delete' })
  const { mutate, isPending } = useSetClientPreferredCleaner()

  const allowed = Boolean(clientId) && (preferred ? canDelete?.can : canCreate?.can)
  if (!allowed && !preferred) return null
  if (!allowed || !clientId) {
    return (
      <span className="preferred-star-slot">
        <PreferredMark />
      </span>
    )
  }

  return (
    <span className="preferred-star-slot">
      <Tooltip
        title={
          preferred ? 'Remove as preferred for this client' : 'Mark as preferred for this client'
        }
      >
        <Button
          type="text"
          className={
            preferred ? 'preferred-star-button preferred-star-on' : 'preferred-star-button'
          }
          size="small"
          loading={isPending}
          icon={preferred ? <PreferredMark /> : <StarOutlined />}
          aria-label={preferred ? 'Remove preferred cleaner' : 'Mark as preferred cleaner'}
          onClick={(event) => {
            // The row is a checkbox: a click on the star must not tick it.
            event.stopPropagation()
            event.preventDefault()
            mutate(
              { clientId, cleanerId, preferred: !preferred },
              {
                onError: (err) => {
                  void message.error(
                    err instanceof Error ? err.message : 'Could not change the preferred cleaner',
                  )
                },
              },
            )
          }}
        />
      </Tooltip>
    </span>
  )
}
