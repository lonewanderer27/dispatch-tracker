/** The columns of the cleaning jobs list that the user can reorder. Actions always stays last. */
export const DEFAULT_COLUMN_ORDER = [
  'assignee',
  'company',
  'status',
  'schedule',
  'client',
  'contact',
  'address',
  'cleaning_type',
  'recurring_type',
  'pets',
  'notes',
  'feedback',
  'rating',
  'hours',
  'total_rate',
  'payment_status',
] as const

export type ColumnKey = (typeof DEFAULT_COLUMN_ORDER)[number]

/** localStorage key of the saved column order. */
export const COLUMN_ORDER_STORAGE_KEY = 'cleaningJobs.columnOrder'

const KNOWN = new Set<string>(DEFAULT_COLUMN_ORDER)

/**
 * The column order from its saved text. Unknown or repeated keys are dropped, and a column missing
 * from the saved text (a new column, or a broken value) goes at the end in its default place.
 */
export function parseColumnOrder(raw: string | null): ColumnKey[] {
  let saved: unknown = []
  if (raw !== null) {
    try {
      saved = JSON.parse(raw) as unknown
    } catch {
      saved = []
    }
  }
  const list = Array.isArray(saved) ? saved : []
  const seen = new Set<string>()
  const order: ColumnKey[] = []
  for (const key of list) {
    if (typeof key === 'string' && KNOWN.has(key) && !seen.has(key)) {
      seen.add(key)
      order.push(key as ColumnKey)
    }
  }
  for (const key of DEFAULT_COLUMN_ORDER) {
    if (!seen.has(key)) order.push(key)
  }
  return order
}
