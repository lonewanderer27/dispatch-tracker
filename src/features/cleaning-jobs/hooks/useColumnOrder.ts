import { useState } from 'react'
import {
  COLUMN_ORDER_STORAGE_KEY,
  parseColumnOrder,
  type ColumnKey,
} from '@/features/cleaning-jobs/utils/columnOrder'

function readSaved(): string | null {
  try {
    return window.localStorage.getItem(COLUMN_ORDER_STORAGE_KEY)
  } catch {
    // Storage can be blocked (private mode, a full disk): the default order is used.
    return null
  }
}

/** The list's column order, saved in this browser's localStorage each time it changes. */
export function useColumnOrder() {
  const [order, setOrderState] = useState<ColumnKey[]>(() => parseColumnOrder(readSaved()))
  const setOrder = (next: ColumnKey[]) => {
    setOrderState(next)
    try {
      window.localStorage.setItem(COLUMN_ORDER_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // The new order still applies for this visit, even when it cannot be saved.
    }
  }
  return { order, setOrder }
}
