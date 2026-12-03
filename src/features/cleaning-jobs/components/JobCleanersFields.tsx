import type { ReactNode } from 'react'
import { Col, Divider, Form, Row } from 'antd'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import type { Cleaner } from '@/types/db'

interface Props {
  companyId: string | undefined
  clientId: string | undefined
  /** The cleaners already on the job (edit); see CleanerAssignment. */
  keptCleaners?: Cleaner[]
  /** The hint under the picker. */
  extra: ReactNode
}

/** "Cleaners (optional)": the heading and the picker that fills `cleaner_ids`. */
export function JobCleanersFields({ companyId, clientId, keptCleaners, extra }: Props) {
  return (
    <>
      <Divider orientation="left" orientationMargin={0}>
        Cleaners (optional)
      </Divider>
      <Row gutter={[24, 0]}>
        <Col span={24}>
          <Form.Item label="Assign cleaners" name="cleaner_ids" extra={extra}>
            <CleanerAssignment
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
