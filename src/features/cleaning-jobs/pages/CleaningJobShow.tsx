import { EditButton, Show } from '@refinedev/antd'
import { useOne } from '@refinedev/core'
import { Descriptions, List, Rate, Space, Typography } from 'antd'
import { useParams } from 'react-router'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** A cleaning job as loaded for the show screen (see SHOW_JOB_SELECT). */
type ShowJobRow = Omit<EditJobRow, 'cleaning_job_cleaning_types'> & {
  contacts: { first_name: string; last_name: string; contact_no: string } | null
  cleaning_statuses: { name: string; color_motif: string } | null
  cleaning_job_cleaning_types: {
    cleaning_types: { name: string; color_motif: string } | null
  }[]
}

/** The cleaner's name as the database stores it: "first middle last", skipping missing parts. */
function cleanerFullName(cleaner: {
  first_name: string
  middle_name: string | null
  last_name: string
}) {
  return [cleaner.first_name, cleaner.middle_name, cleaner.last_name].filter(Boolean).join(' ')
}

/** Every field of one job, read-only, with its notes in full and its feedback. Edit is in the header. */
export function CleaningJobShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)
  const feedbacks = useClientFeedbacks(id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={<EditButton resource="cleaning_jobs" recordItemId={id} />}
    >
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Date and time">
          {job ? formatSchedule(job.schedule, timeZone) : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Status">
          {job?.cleaning_statuses ? (
            <ColorMotifTag motif={job.cleaning_statuses.color_motif}>
              {job.cleaning_statuses.name}
            </ColorMotifTag>
          ) : (
            '-'
          )}
        </Descriptions.Item>
        <Descriptions.Item label="Company">
          {job?.clients?.companies?.name ?? '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Client">{job?.clients?.name ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="Contact">
          {job?.contacts
            ? `${job.contacts.first_name} ${job.contacts.last_name} (${job.contacts.contact_no})`
            : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Property address">
          <AddressLink address={address.data} />
        </Descriptions.Item>
        <Descriptions.Item label="Cleaning types">
          <Space wrap>
            {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
              row.cleaning_types ? (
                <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                  {row.cleaning_types.name}
                </ColorMotifTag>
              ) : null,
            )}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="Cleaners">
          {job && job.cleaning_job_assignments.length > 0
            ? job.cleaning_job_assignments
                .map((row) => (row.cleaners ? cleanerFullName(row.cleaners) : ''))
                .filter(Boolean)
                .join(', ')
            : 'Unassigned'}
        </Descriptions.Item>
        <Descriptions.Item label="Rate">{job ? CAD.format(job.rate) : '-'}</Descriptions.Item>
        <Descriptions.Item label="Est. hours">{job?.est_hours ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="Pets">
          <span style={{ whiteSpace: 'pre-wrap' }}>{job?.pets ?? '-'}</span>
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Notes
      </Typography.Title>
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>
        {job?.description ?? '-'}
      </Typography.Paragraph>

      <Typography.Title level={5}>Feedback</Typography.Title>
      <List
        loading={feedbacks.isLoading}
        dataSource={feedbacks.data ?? []}
        renderItem={(item) => (
          <List.Item>
            <List.Item.Meta
              title={<Rate disabled value={item.rating} />}
              description={
                <>
                  <div>
                    {item.feedback ?? (
                      <Typography.Text type="secondary">No comment</Typography.Text>
                    )}
                  </div>
                  <Typography.Text type="secondary">
                    {formatSchedule(item.created_at, timeZone)}
                  </Typography.Text>
                </>
              }
            />
          </List.Item>
        )}
      />
    </Show>
  )
}
