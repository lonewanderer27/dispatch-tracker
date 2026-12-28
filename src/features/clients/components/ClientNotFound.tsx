import { Button, Result } from 'antd'
import { useNavigate } from 'react-router'

interface Props {
  /** The load error, when the client could not be read; otherwise it does not exist. */
  error?: Error | null
}

/** Shown by the View page when the client in the URL does not exist or cannot be read. */
export function ClientNotFound({ error }: Props) {
  const navigate = useNavigate()
  return (
    <Result
      status={error ? 'error' : '404'}
      title={error ? 'The client could not be loaded' : 'Client not found'}
      subTitle={error?.message ?? 'It may have been removed, or the link is wrong.'}
      extra={
        <Button
          type="primary"
          onClick={() => {
            void navigate('/clients')
          }}
        >
          Back to clients
        </Button>
      }
    />
  )
}
