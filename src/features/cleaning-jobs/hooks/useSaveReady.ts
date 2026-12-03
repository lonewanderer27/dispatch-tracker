import { useEffect, useState } from 'react'

/** The part of an antd form this hook uses, so it can be tested with a fake. */
interface Validatable {
  validateFields: (options: { validateOnly: boolean }) => Promise<unknown>
}

/**
 * Whether every required field is valid. Checked again whenever `watched` changes. Only the latest
 * check counts: a check that finishes after a newer one has started is ignored, so a quick edit
 * cannot leave Save enabled on an invalid form.
 */
export function useSaveReady(form: Validatable, watched: unknown): boolean {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let latest = true
    form.validateFields({ validateOnly: true }).then(
      () => {
        if (latest) setReady(true)
      },
      () => {
        if (latest) setReady(false)
      },
    )
    return () => {
      latest = false
    }
  }, [form, watched])

  return ready
}
