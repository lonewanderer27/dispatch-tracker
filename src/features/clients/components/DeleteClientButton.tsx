import { useState } from 'react'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { DeleteOutlined } from '@ant-design/icons'
import { Button, Popconfirm, message } from 'antd'
import { deleteClient } from '@/features/clients/api/deleteClient'
import { clientListKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

interface Props {
  clientId: string
}

/** Deletes a client through delete_client, after a confirmation, then refreshes the clients list. */
export function DeleteClientButton({ clientId }: Props) {
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState(false)

  async function onConfirm() {
    setDeleting(true)
    try {
      await deleteClient(supabase, clientId)
      await invalidate({ resource: 'clients', invalidates: ['list'] })
      await queryClient.invalidateQueries({ queryKey: clientListKey })
      void message.success('Client deleted')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Popconfirm
      title="Delete this client? Its contacts are deleted too."
      okText="Delete"
      okButtonProps={{ danger: true }}
      cancelText="Cancel"
      onConfirm={() => void onConfirm()}
    >
      <Button
        size="small"
        aria-label="delete"
        icon={<DeleteOutlined />}
        loading={deleting}
        danger
      />
    </Popconfirm>
  )
}
