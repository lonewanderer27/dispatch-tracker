import { useEffect, useId } from 'react'
import { useSelect } from '@refinedev/antd'
import { Button, Form, Input, Select, Skeleton, Typography, message } from 'antd'
import type {
  SaveOwnProfileInput,
  SaveOwnProfileResult,
} from '@/features/profile/hooks/useOwnProfile'
import { Card } from '@/shared/ui/Card'
import type { Company, UserRow } from '@/types/db'

interface Props {
  isLoaded: boolean
  profile: UserRow | undefined
  email: string
  pendingEmail: string | null
  canEditCompany: boolean
  isSaving: boolean
  onSave: (input: SaveOwnProfileInput) => Promise<SaveOwnProfileResult>
}

interface FormValues {
  email: string
  display_name?: string
  company_id?: string | null
}

/** Form card for updating the signed-in user's Email, Nickname, and (for Super Admins) Company. */
export function ProfileBasicInfoCard({
  isLoaded,
  profile,
  email,
  pendingEmail,
  canEditCompany,
  isSaving,
  onSave,
}: Props) {
  const headingId = useId()
  const [form] = Form.useForm<FormValues>()

  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
    queryOptions: { enabled: canEditCompany },
  })

  useEffect(() => {
    if (!isLoaded || !profile) return
    form.setFieldsValue({
      email,
      display_name: profile.display_name,
      company_id: profile.company_id,
    })
  }, [isLoaded, email, profile, form])

  async function onFinish(values: FormValues) {
    try {
      const result = await onSave({
        email: values.email,
        displayName: values.display_name ?? '',
        companyId: canEditCompany ? (values.company_id ?? null) : (profile?.company_id ?? null),
      })
      if (result.profileSaved && result.emailRequested) {
        void message.success('Profile saved. Check your email to confirm the new address.')
      } else if (result.profileSaved) {
        void message.success('Profile saved')
      } else if (result.emailRequested) {
        void message.success(
          'Confirmation email sent. Check your email to confirm the new address.',
        )
      } else {
        void message.info('No changes to save')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Update failed')
    }
  }

  return (
    <Card title={<span id={headingId}>Basic information</span>}>
      {isLoaded && profile ? (
        <Form
          form={form}
          layout="vertical"
          aria-labelledby={headingId}
          validateTrigger={['onBlur', 'onSubmit']}
          initialValues={{
            email,
            display_name: profile.display_name,
            company_id: profile.company_id,
          }}
          onFinish={(values: FormValues) => {
            void onFinish(values)
          }}
        >
          <Form.Item
            label="Email"
            name="email"
            rules={[
              { required: true, whitespace: true, message: 'Email is required' },
              { type: 'email', message: 'Enter a valid email address' },
            ]}
            extra={
              pendingEmail
                ? `Pending confirmation for ${pendingEmail}. Check your email to confirm.`
                : undefined
            }
          >
            <Input
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </Form.Item>

          <Form.Item
            label="Nickname"
            name="display_name"
            rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
            extra="Display name shown in the top bar and user lists."
          >
            <Input placeholder="Your nickname" autoComplete="nickname" maxLength={100} showCount />
          </Form.Item>

          {canEditCompany ? (
            <Form.Item
              label="Company"
              name="company_id"
              normalize={(value: string | undefined) => value ?? null}
            >
              <Select {...companySelectProps} allowClear placeholder="None" />
            </Form.Item>
          ) : (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
              Your role and company are managed by a Super Admin on the Users page.
            </Typography.Paragraph>
          )}

          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={isSaving}>
              Save changes
            </Button>
          </Form.Item>
        </Form>
      ) : (
        <div data-testid="profile-basic-loading">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      )}
    </Card>
  )
}
