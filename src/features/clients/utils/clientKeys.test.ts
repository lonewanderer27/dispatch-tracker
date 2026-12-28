import { describe, expect, it } from 'vitest'
import {
  clientDetailKey,
  clientInvoicesKey,
  clientJobsKey,
  clientListKey,
  clientListPageKey,
} from '@/features/clients/utils/clientKeys'
import { DEFAULT_CLIENT_QUERY } from '@/features/clients/utils/clientQuery'

describe('clientKeys', () => {
  it('builds distinct query keys for list, detail, jobs and invoices', () => {
    expect(clientListPageKey(DEFAULT_CLIENT_QUERY)).toEqual([
      ...clientListKey,
      'page',
      DEFAULT_CLIENT_QUERY,
    ])
    expect(clientDetailKey('c1')).toEqual(['client-detail', 'c1'])
    expect(clientJobsKey('c1')).toEqual(['client-jobs', 'c1'])
    expect(clientInvoicesKey('c1')).toEqual(['client-invoices', 'c1'])
  })
})
