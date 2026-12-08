import { useEffect, useState } from 'react'
import { useCreate, useDelete, useInvalidate, useList, useUpdate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Divider,
  Flex,
  Form,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Typography,
} from 'antd'
import { useSearchParams } from 'react-router'
import { ContactFields } from '@/features/clients/components/ContactFields'
import { clientListKey } from '@/features/clients/utils/clientKeys'
import { contactFullName } from '@/features/clients/utils/contactName'
import {
  hasContactChanges,
  toContactFormValues,
  toContactInput,
  type ContactValues,
} from '@/features/clients/utils/contactInput'
import {
  CONTACT_PARAM,
  NEW_CONTACT_PARAM,
  resolveContactSelection,
} from '@/features/clients/utils/resolveContactSelection'
import type { Contact } from '@/types/db'

// The whole form is the contact, so its values sit at the root. A stable array: the form watches it.
const WHOLE_FORM: (string | number)[] = []
const NO_VALUES: ContactValues = {}
const NO_CONTACTS: Contact[] = []
// The data provider shows the error itself otherwise; this section shows its own messages.
const QUIET = { successNotification: false, errorNotification: false } as const

interface Props {
  clientId: string
}

/**
 * The contacts of one client on the Edit Client page: a dropdown, the contact fields for the chosen
 * contact, and Add, Update and Delete. The chosen contact is kept in the URL (`?contact=<id>`, or
 * `?contact=new` while adding). With no param the first contact is chosen.
 */
export function ClientContactsSection({ clientId }: Props) {
  // Static message does not render under React 19; use the App instance.
  const { message } = App.useApp()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<ContactValues>()
  const [busy, setBusy] = useState(false)
  const { mutateAsync: createContact } = useCreate()
  const { mutateAsync: updateContact } = useUpdate()
  const { mutateAsync: deleteContact } = useDelete()

  const { result, query } = useList<Contact>({
    resource: 'contacts',
    pagination: { mode: 'off' },
    filters: [{ field: 'client_id', operator: 'eq', value: clientId }],
    sorters: [
      { field: 'last_name', order: 'asc' },
      { field: 'first_name', order: 'asc' },
    ],
  })
  // The type says data is always set; it is undefined until the first load.
  const contacts = (result.data as Contact[] | undefined) ?? NO_CONTACTS
  const isLoaded = query.isSuccess
  const error = query.error

  const selection = resolveContactSelection(searchParams.get(CONTACT_PARAM), contacts)
  const savedContact = selection.mode === 'edit' ? selection.contact : undefined
  const selectionKey = savedContact ? savedContact.id : selection.mode
  const initial = savedContact ? toContactFormValues(savedContact) : NO_VALUES

  // Only a change of the chosen contact resets the form. A refetch of the same contact must not
  // wipe what the user has typed.
  useEffect(() => {
    if (!isLoaded || selection.mode === 'empty') return
    form.resetFields()
    form.setFieldsValue(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, selectionKey, form])

  const values = Form.useWatch(WHOLE_FORM, form) as ContactValues | undefined
  const dirty = selection.mode !== 'empty' && hasContactChanges(initial, values)

  function setParam(value: string | null) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value === null) next.delete(CONTACT_PARAM)
      else next.set(CONTACT_PARAM, value)
      return next
    })
  }

  // Never drop typed changes silently.
  function confirmDiscard(proceed: () => void) {
    if (!dirty) {
      proceed()
      return
    }
    Modal.confirm({
      title: 'Discard your changes?',
      content: 'What you typed for this contact has not been saved yet.',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: proceed,
    })
  }

  async function refresh() {
    await invalidate({ resource: 'contacts', invalidates: ['list'] })
    await invalidate({ resource: 'clients', invalidates: ['list'] })
    await queryClient.invalidateQueries({ queryKey: clientListKey })
  }

  async function onFinish(formValues: ContactValues) {
    setBusy(true)
    try {
      const input = toContactInput(formValues)
      if (selection.mode === 'add') {
        const created = await createContact({
          resource: 'contacts',
          values: { ...input, client_id: clientId },
          ...QUIET,
        })
        await refresh()
        void message.success('Contact added')
        setParam((created.data as Contact).id)
      } else if (selection.mode === 'edit') {
        await updateContact({
          resource: 'contacts',
          id: selection.contact.id,
          values: input,
          ...QUIET,
        })
        await refresh()
        void message.success('Contact updated')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'The change failed')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (selection.mode !== 'edit') return
    setBusy(true)
    try {
      await deleteContact({ resource: 'contacts', id: selection.contact.id, ...QUIET })
      await refresh()
      void message.success('Contact deleted')
      setParam(null)
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <Divider />
      <Typography.Title level={4}>Contacts</Typography.Title>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Form
        form={form}
        layout="vertical"
        onFinish={(formValues: ContactValues) => void onFinish(formValues)}
      >
        {!isLoaded && !error ? <Spin /> : null}
        {isLoaded ? (
          <>
            <Flex gap={8} align="end" wrap style={{ marginBottom: 16 }}>
              <Flex vertical gap={4} style={{ flex: 1, minWidth: 240 }}>
                <label htmlFor="client-contact-select">Contact</label>
                <Select
                  id="client-contact-select"
                  value={savedContact?.id}
                  placeholder={
                    selection.mode === 'add' ? 'Adding a new contact' : 'Choose a contact'
                  }
                  disabled={contacts.length === 0}
                  options={contacts.map((contact) => ({
                    value: contact.id,
                    label: contactFullName(contact),
                  }))}
                  onChange={(id: string) => {
                    confirmDiscard(() => {
                      setParam(id)
                    })
                  }}
                />
              </Flex>
              <Button
                icon={<PlusOutlined aria-hidden />}
                disabled={selection.mode === 'add'}
                onClick={() => {
                  confirmDiscard(() => {
                    setParam(NEW_CONTACT_PARAM)
                  })
                }}
              >
                Add contact
              </Button>
              {selection.mode === 'edit' ? (
                <Popconfirm
                  title={`Delete ${contactFullName(selection.contact)}?`}
                  description="This cannot be undone."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  cancelText="Cancel"
                  onConfirm={() => void onDelete()}
                >
                  <Button danger icon={<DeleteOutlined aria-hidden />} loading={busy}>
                    Delete contact
                  </Button>
                </Popconfirm>
              ) : null}
            </Flex>
            {selection.mode === 'empty' ? (
              <Typography.Paragraph type="secondary">
                This client has no contacts yet.
              </Typography.Paragraph>
            ) : (
              <>
                <Row gutter={16}>
                  <ContactFields namePath={WHOLE_FORM} />
                </Row>
                <Flex gap={8}>
                  {selection.mode === 'add' ? (
                    <>
                      <Button type="primary" htmlType="submit" loading={busy}>
                        Create contact
                      </Button>
                      <Button
                        onClick={() => {
                          confirmDiscard(() => {
                            setParam(null)
                          })
                        }}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button type="primary" htmlType="submit" loading={busy} disabled={!dirty}>
                      Update
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </>
        ) : null}
      </Form>
    </section>
  )
}
