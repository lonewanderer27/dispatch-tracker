import { useMemo } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useList } from '@refinedev/core'
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Flex,
  Grid,
  Row,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd'
import { Link, useParams } from 'react-router'
import type { ClientInvoiceRow } from '@/features/clients/api/fetchClientInvoices'
import type { ClientJobRow } from '@/features/clients/api/fetchClientJobs'
import { ClientContactDetails } from '@/features/clients/components/ClientContactDetails'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
import { ClientNotFound } from '@/features/clients/components/ClientNotFound'
import { PreferredCleanerTags } from '@/features/clients/components/PreferredCleanerTags'
import { useClient } from '@/features/clients/hooks/useClient'
import { useClientInvoiceModal } from '@/features/clients/hooks/useClientInvoiceModal'
import { useClientInvoices } from '@/features/clients/hooks/useClientInvoices'
import { useClientJobs } from '@/features/clients/hooks/useClientJobs'
import { useClientProperties } from '@/features/clients/hooks/useClientProperties'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import { invoiceStatus, VOID_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { AddressLink } from '@/shared/maps/AddressLink'
import { formatDate, formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Tables } from '@/types/db'

const DESCRIPTION_STYLES = {
  label: { width: 142 },
  content: { minWidth: 0, overflowWrap: 'anywhere' },
} as const
const NO_JOBS: ClientJobRow[] = []
const NO_INVOICES: ClientInvoiceRow[] = []

function SectionTitle({ children }: { children: string }) {
  return (
    <Typography.Title level={5} style={{ margin: 0 }}>
      {children}
    </Typography.Title>
  )
}

/**
 * Read-only View Client page for every role: client overview (company, preferred cleaners),
 * contacts, properties (with addresses, types, square feet, parking instructions), cleaning job
 * history, and invoices. Admin and Super Admin also see Create invoice and Edit in the header.
 */
export function ClientShow() {
  const { id } = useParams()
  const screens = Grid.useBreakpoint()
  const descriptionLayout = screens.xs === true && !screens.sm ? 'vertical' : 'horizontal'
  const descriptionStyles = descriptionLayout === 'vertical' ? undefined : DESCRIPTION_STYLES
  const { timeZone } = usePreferredTimeZone()
  const { data: client, isLoading, error } = useClient(id)
  const clientIds = useMemo(() => (id ? [id] : []), [id])
  const {
    properties,
    isLoaded: propertiesLoaded,
    error: propertiesError,
  } = useClientProperties(clientIds)
  const { result: propertyTypeRows } = useList<Tables<'property_types'>>({
    resource: 'property_types',
    pagination: { mode: 'off' },
  })
  const jobsQuery = useClientJobs(id)
  const invoicesQuery = useClientInvoices(id)
  const invoiceModal = useClientInvoiceModal()

  const propertyTypeNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of (propertyTypeRows.data as Tables<'property_types'>[] | undefined) ?? []) {
      map.set(row.id, row.name)
    }
    return map
  }, [propertyTypeRows.data])

  const propertyAddressById = useMemo(() => {
    const map = new Map<string, string>()
    for (const property of properties) {
      map.set(property.id, property.summary_address)
    }
    return map
  }, [properties])

  if (!isLoading && (error || !client)) return <ClientNotFound error={error} />

  const preferredCleaners = (client?.preferred_cleaners ?? []).flatMap((link) =>
    link.cleaners ? [link.cleaners] : [],
  )
  const jobs = jobsQuery.data ?? NO_JOBS
  const invoices = invoicesQuery.data ?? NO_INVOICES

  const jobColumns: TableColumnsType<ClientJobRow> = [
    {
      key: 'schedule',
      title: 'Date',
      render: (_, job) => (
        <Link to={`/cleaning-jobs/show/${job.id}`}>{formatSchedule(job.schedule, timeZone)}</Link>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, job) =>
        job.cleaning_statuses ? (
          <ColorMotifTag motif={job.cleaning_statuses.color_motif}>
            {job.cleaning_statuses.name}
          </ColorMotifTag>
        ) : (
          '-'
        ),
    },
    {
      key: 'types',
      title: 'Types',
      render: (_, job) => {
        const types = job.cleaning_job_cleaning_types.flatMap((link) =>
          link.cleaning_types ? [link.cleaning_types] : [],
        )
        if (types.length === 0) return '-'
        return (
          <Space wrap size={[4, 4]}>
            {types.map((type, index) => (
              <ColorMotifTag key={index} motif={type.color_motif}>
                {type.name}
              </ColorMotifTag>
            ))}
          </Space>
        )
      },
    },
    {
      key: 'property',
      title: 'Property',
      render: (_, job) => {
        const address = propertyAddressById.get(job.property_id)
        return address ? (
          <span style={{ display: 'inline-block', maxWidth: 320, whiteSpace: 'normal' }}>
            {address}
          </span>
        ) : (
          '-'
        )
      },
    },
    {
      key: 'cleaners',
      title: 'Cleaners',
      render: (_, job) => {
        const names = job.cleaning_job_assignments.flatMap((link) =>
          link.cleaners ? [cleanerLabel(link.cleaners)] : [],
        )
        if (names.length === 0) {
          return <Typography.Text type="secondary">Unassigned</Typography.Text>
        }
        return (
          <Space wrap size={[4, 4]}>
            {names.map((name) => (
              <Tag key={name} style={{ marginInlineEnd: 0 }}>
                {name}
              </Tag>
            ))}
          </Space>
        )
      },
    },
    {
      key: 'total_rate',
      title: 'Total rate',
      align: 'right',
      render: (_, job) => formatCad(job.total_rate),
    },
  ]

  const invoiceColumns: TableColumnsType<ClientInvoiceRow> = [
    {
      key: 'number',
      title: 'Number',
      render: (_, invoice) => (
        <Link to={`/invoices/show/${invoice.id}`}>{invoice.invoice_number}</Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, invoice) => formatInvoiceDate(invoice.invoice_date),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, invoice) => {
        const status = invoiceStatus(invoice.invoice_status_id)
        return <ColorMotifTag motif={status?.motif}>{status?.name ?? '-'}</ColorMotifTag>
      },
    },
    {
      key: 'issuer',
      title: 'Issued by',
      render: (_, invoice) => <CompanyTag company={invoice.issuer} />,
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, invoice) => formatCad(invoice.total),
    },
  ]

  return (
    <Show
      title={client ? client.name : 'Client'}
      isLoading={isLoading}
      canDelete={false}
      canEdit={false}
      headerButtons={() =>
        client ? (
          <Space wrap>
            {invoiceModal.canCreateInvoice ? (
              <Button
                icon={<FileTextOutlined />}
                loading={invoiceModal.invoicingClientId === client.id}
                disabled={invoiceModal.isBusy}
                onClick={() => {
                  void invoiceModal.startForClient({
                    id: client.id,
                    name: client.name,
                    company_id: client.company_id,
                  })
                }}
              >
                Create invoice
              </Button>
            ) : null}
            <EditButton
              resource="clients"
              recordItemId={client.id}
              accessControl={{ enabled: true, hideIfUnauthorized: true }}
            />
          </Space>
        ) : null
      }
    >
      {client ? (
        <Row gutter={[20, 20]} style={{ maxWidth: 1680 }}>
          <Col xs={24} xxl={9} style={{ minWidth: 0 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12} lg={11} xxl={24} style={{ minWidth: 0 }}>
                <Flex vertical gap={16}>
                  <Card size="small" title={<SectionTitle>Client</SectionTitle>}>
                    <Descriptions
                      bordered
                      column={1}
                      size="small"
                      layout={descriptionLayout}
                      styles={descriptionStyles}
                    >
                      <Descriptions.Item label="Name">{client.name}</Descriptions.Item>
                      <Descriptions.Item label="Company">
                        <CompanyTag company={client.companies} />
                      </Descriptions.Item>
                      <Descriptions.Item label="Preferred cleaners">
                        <PreferredCleanerTags cleaners={preferredCleaners} />
                      </Descriptions.Item>
                      <Descriptions.Item label="Created">
                        <span title={formatSchedule(client.created_at, timeZone)}>
                          {formatDate(client.created_at, timeZone)}
                        </span>
                      </Descriptions.Item>
                    </Descriptions>
                  </Card>

                  <Card size="small" title={<SectionTitle>Contacts</SectionTitle>}>
                    {client.contacts.length === 0 ? (
                      <Typography.Text type="secondary">No contacts</Typography.Text>
                    ) : (
                      <ClientContactDetails clientName={client.name} contacts={client.contacts} />
                    )}
                  </Card>
                </Flex>
              </Col>

              <Col xs={24} md={12} lg={13} xxl={24} style={{ minWidth: 0 }}>
                <Card size="small" title={<SectionTitle>Properties</SectionTitle>}>
                  {propertiesError ? (
                    <Alert type="error" showIcon message={propertiesError.message} />
                  ) : !propertiesLoaded ? (
                    <Spin size="small" />
                  ) : properties.length === 0 ? (
                    <Typography.Text type="secondary">No properties</Typography.Text>
                  ) : (
                    <Flex vertical gap={12}>
                      {properties.map((property) => (
                        <Descriptions
                          key={property.id}
                          bordered
                          column={1}
                          size="small"
                          layout={descriptionLayout}
                          styles={descriptionStyles}
                        >
                          <Descriptions.Item label="Address">
                            <AddressLink address={property.summary_address} />
                          </Descriptions.Item>
                          <Descriptions.Item label="Property type">
                            {propertyTypeNames.get(property.property_type_id) ?? '-'}
                          </Descriptions.Item>
                          {property.sqft !== null ? (
                            <Descriptions.Item label="Square feet">
                              {`${property.sqft.toLocaleString()} sq ft`}
                            </Descriptions.Item>
                          ) : null}
                          {property.parking_instructions?.trim() ? (
                            <Descriptions.Item label="Parking">
                              <span style={{ whiteSpace: 'pre-wrap' }}>
                                {property.parking_instructions}
                              </span>
                            </Descriptions.Item>
                          ) : null}
                        </Descriptions>
                      ))}
                    </Flex>
                  )}
                </Card>
              </Col>
            </Row>
          </Col>

          <Col xs={24} xxl={15} style={{ minWidth: 0 }}>
            <Flex vertical gap={16}>
              <Card
                size="small"
                title={<SectionTitle>Cleaning jobs</SectionTitle>}
                extra={
                  jobs.length > 0 ? (
                    <Link to={`/cleaning-jobs?range=all&client=${client.id}`}>
                      View in Cleaning Jobs
                    </Link>
                  ) : null
                }
              >
                {jobsQuery.error ? (
                  <Alert type="error" showIcon message={jobsQuery.error.message} />
                ) : (
                  <Table<ClientJobRow>
                    size="small"
                    rowKey="id"
                    dataSource={jobs}
                    loading={jobsQuery.isLoading}
                    columns={jobColumns}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: 'No cleaning jobs yet' }}
                    pagination={{ pageSize: 5, hideOnSinglePage: true, size: 'small' }}
                  />
                )}
              </Card>

              <Card
                size="small"
                title={<SectionTitle>Invoices</SectionTitle>}
                extra={
                  invoices.length > 0 ? (
                    <Link to={`/invoices?billTo=${client.id}&void=1`}>View in Invoices</Link>
                  ) : null
                }
              >
                {invoicesQuery.error ? (
                  <Alert type="error" showIcon message={invoicesQuery.error.message} />
                ) : (
                  <Table<ClientInvoiceRow>
                    size="small"
                    rowKey="id"
                    dataSource={invoices}
                    loading={invoicesQuery.isLoading}
                    columns={invoiceColumns}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: 'No invoices yet' }}
                    onRow={(record) =>
                      record.invoice_status_id === VOID_STATUS_ID
                        ? { style: { opacity: 0.55 } }
                        : {}
                    }
                    pagination={{ pageSize: 5, hideOnSinglePage: true, size: 'small' }}
                  />
                )}
              </Card>
            </Flex>
          </Col>
        </Row>
      ) : null}
      <ClientDoneJobsModal {...invoiceModal.doneJobsModalProps} />
      <ExistingInvoicesModal {...invoiceModal.existingInvoicesModalProps} />
    </Show>
  )
}
