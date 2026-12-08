import { describe, expect, it } from 'vitest'
import {
  errorMessage,
  isConflict,
  RpcError,
  throwIfError,
} from '@/features/invoices/utils/rpcError'

describe('rpcError', () => {
  it('throws the database message with its code', () => {
    expect(() => {
      throwIfError({ message: 'Reload and try again.', code: '40001' })
    }).toThrow(new RpcError('Reload and try again.', '40001'))
    expect(() => {
      throwIfError(null)
    }).not.toThrow()
  })

  it('tells a conflict from other refusals', () => {
    expect(isConflict(new RpcError('stale', '40001'))).toBe(true)
    expect(isConflict(new RpcError('no', '42501'))).toBe(false)
    expect(isConflict(new Error('stale'))).toBe(false)
  })

  it('gives the error message, or the fallback', () => {
    expect(errorMessage(new RpcError('No GST rate', '22023'), 'Failed')).toBe('No GST rate')
    expect(errorMessage('boom', 'Failed')).toBe('Failed')
  })
})
