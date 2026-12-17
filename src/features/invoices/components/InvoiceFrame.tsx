import { Alert, Empty, Spin } from 'antd'

interface Props {
  /** The page render-invoice returned; undefined while there is none yet. */
  html: string | undefined
  /** The frame's accessible name, for example "Invoice preview". */
  title: string
  loading: boolean
  error: Error | null
  /** Shown when there is no page and nothing is loading. */
  emptyText: string
}

/**
 * An invoice page shown as the template made it, in an iframe sandboxed without `allow-scripts`
 * or `allow-same-origin` (0018): the template HTML is Admin input, so nothing in it runs and it
 * cannot reach the app. A4-sized; the last page stays visible while the next one loads.
 */
export function InvoiceFrame({ html, title, loading, error, emptyText }: Props) {
  return (
    <div>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 12 }} />
      ) : null}
      <Spin spinning={loading}>
        {html === undefined ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
        ) : (
          <iframe
            title={title}
            sandbox="allow-modals"
            srcDoc={html}
            style={{
              display: 'block',
              width: '100%',
              height: 1123,
              border: '1px solid rgba(0, 0, 0, 0.15)',
              borderRadius: 8,
              background: '#fff',
            }}
          />
        )}
      </Spin>
    </div>
  )
}
