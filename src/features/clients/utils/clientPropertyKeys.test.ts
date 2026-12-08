import { describe, expect, it } from 'vitest'
import {
  CLIENT_PROPERTIES_KEY,
  clientPropertiesKey,
} from '@/features/clients/utils/clientPropertyKeys'

describe('clientPropertiesKey', () => {
  it('starts with the shared key, then the client ids', () => {
    expect(clientPropertiesKey(['c1', 'c2'])).toEqual([CLIENT_PROPERTIES_KEY, 'c1', 'c2'])
  })
})
