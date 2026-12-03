import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'

/** A validation that the test settles by hand, so the order it finishes in can be chosen. */
function deferred() {
  let resolve!: () => void
  let reject!: () => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useSaveReady', () => {
  it('is false until the form has been checked and is valid', async () => {
    const check = deferred()
    const form = { validateFields: () => check.promise }
    const { result } = renderHook(() => useSaveReady(form, 'v1'))
    expect(result.current).toBe(false)
    check.resolve()
    await waitFor(() => {
      expect(result.current).toBe(true)
    })
  })

  it('ignores an older check that finishes after a newer one', async () => {
    const older = deferred()
    const newer = deferred()
    const checks = [older, newer]
    const form = { validateFields: () => checks.shift()?.promise ?? Promise.resolve() }
    const { result, rerender } = renderHook(({ watched }) => useSaveReady(form, watched), {
      initialProps: { watched: 'valid' },
    })
    // A field is cleared, so the form is checked again.
    rerender({ watched: 'cleared' })
    // The newer check says invalid; the older one, which started first, says valid and lands last.
    newer.reject()
    await waitFor(() => {
      expect(result.current).toBe(false)
    })
    older.resolve()
    await new Promise((resolve) => {
      setTimeout(resolve, 20)
    })
    expect(result.current).toBe(false)
  })

  it('becomes false when a field becomes invalid after the form was valid', async () => {
    const first = deferred()
    const second = deferred()
    const checks = [first, second]
    const form = { validateFields: () => checks.shift()?.promise ?? Promise.resolve() }
    const { result, rerender } = renderHook(({ watched }) => useSaveReady(form, watched), {
      initialProps: { watched: 'a' },
    })
    first.resolve()
    await waitFor(() => {
      expect(result.current).toBe(true)
    })
    rerender({ watched: 'b' })
    second.reject()
    await waitFor(() => {
      expect(result.current).toBe(false)
    })
  })
})
