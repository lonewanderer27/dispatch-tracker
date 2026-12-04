import { Modal, Typography } from 'antd'

interface Props {
  /** The notes to show in full; null when the modal is closed. */
  notes: string | null
  /** The client name, for the title. */
  clientName: string
  onClose: () => void
}

/** The full notes of one job, opened from the Read more button in the list. */
export function NotesModal({ notes, clientName, onClose }: Props) {
  return (
    <Modal
      open={notes !== null}
      title={`Notes for ${clientName}`}
      footer={null}
      onCancel={onClose}
    >
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
        {notes}
      </Typography.Paragraph>
    </Modal>
  )
}
