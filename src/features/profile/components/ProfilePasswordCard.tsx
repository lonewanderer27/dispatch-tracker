import { useId, useState } from 'react'
import { Button, Form, Input, message } from 'antd'
import { updateOwnPassword } from '@/features/profile/api/updateOwnPassword'
import { supabase } from '@/shared/supabase'
import { Card } from '@/shared/ui/Card'

interface PasswordFormValues {
  current_password: string
  new_password: string
  confirm_password: string
}

/** Lets the signed-in user change their password after confirming their current password. */
export function ProfilePasswordCard() {
  const headingId = useId()
  const [form] = Form.useForm<PasswordFormValues>()
  const [isSaving, setIsSaving] = useState(false)

  async function onFinish(values: PasswordFormValues) {
    setIsSaving(true)
    try {
      await updateOwnPassword(supabase, {
        currentPassword: values.current_password,
        newPassword: values.new_password,
      })
      form.resetFields()
      void message.success('Password updated')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Password update failed')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card title={<span id={headingId}>Change password</span>}>
      <Form
        form={form}
        layout="vertical"
        aria-labelledby={headingId}
        validateTrigger={['onBlur', 'onSubmit']}
        onFinish={(values: PasswordFormValues) => {
          void onFinish(values)
        }}
      >
        <Form.Item
          label="Current password"
          name="current_password"
          rules={[{ required: true, message: 'Current password is required' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          label="New password"
          name="new_password"
          dependencies={['current_password']}
          extra="At least 8 characters, different from your current password."
          rules={[
            { required: true, message: 'New password is required' },
            { min: 8, message: 'Password must be at least 8 characters' },
            ({ getFieldValue }) => ({
              validator(_, value: string | undefined) {
                const current = getFieldValue('current_password') as string | undefined
                if (!value || current !== value) return Promise.resolve()
                return Promise.reject(
                  new Error('New password must be different from current password'),
                )
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Confirm new password"
          name="confirm_password"
          dependencies={['new_password']}
          rules={[
            { required: true, message: 'Please confirm your new password' },
            ({ getFieldValue }) => ({
              validator(_, value: string | undefined) {
                const next = getFieldValue('new_password') as string | undefined
                if (!value || next === value) return Promise.resolve()
                return Promise.reject(new Error('Passwords do not match'))
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item style={{ marginBottom: 0 }}>
          <Button type="primary" htmlType="submit" loading={isSaving}>
            Update password
          </Button>
        </Form.Item>
      </Form>
    </Card>
  )
}
