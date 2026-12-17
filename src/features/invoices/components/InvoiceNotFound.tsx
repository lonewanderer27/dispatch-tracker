import { Button, Result } from 'antd'
import { useNavigate } from 'react-router'

interface Props {
  /** The load error, when the invoice could not be read; otherwise it does not exist. */
  error?: Error | null
}

/** Shown by the Edit and View pages when the invoice in the URL does not exist or cannot be read. */
export function InvoiceNotFound({ error }: Props) {
  const navigate = useNavigate()
  return (
    <Result
      status={error ? 'error' : '404'}
      title={error ? 'The invoice could not be loaded' : 'Invoice not found'}
      subTitle={error?.message ?? 'It may have been removed, or the link is wrong.'}
      extra={
        <Button
          type="primary"
          onClick={() => {
            void navigate('/invoices')
          }}
        >
          Back to invoices
        </Button>
      }
    />
  )
}
