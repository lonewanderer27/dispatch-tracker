export const CUSTOM_REASON_VALUE = '__custom__'

export const EXTENSION_HOUR_SUGGESTIONS: readonly number[] = [0.5, 1, 1.5, 2, 3, 4]

export const EXTENSION_REASON_OPTIONS: readonly { value: string; label: string }[] = [
  {
    value: 'Property larger / dirtier than estimated',
    label: 'Property larger / dirtier than estimated',
  },
  {
    value: 'Client requested additional areas or tasks',
    label: 'Client requested additional areas or tasks',
  },
  {
    value: 'Heavy buildup (kitchen / bathrooms / appliances)',
    label: 'Heavy buildup (kitchen / bathrooms / appliances)',
  },
  {
    value: 'Pet hair / odor extra treatment',
    label: 'Pet hair / odor extra treatment',
  },
  {
    value: 'Post-renovation / construction dust',
    label: 'Post-renovation / construction dust',
  },
  {
    value: 'Access or parking delay',
    label: 'Access or parking delay',
  },
  {
    value: CUSTOM_REASON_VALUE,
    label: 'Custom',
  },
]

/** Formats numeric hours without trailing zeroes, e.g. `1 hr`, `4 hrs`, `5.5 hrs`. */
export function formatHours(value: number): string {
  const normalized = Number.isInteger(value) ? value : Number(value.toFixed(2))
  return `${String(normalized)} ${normalized === 1 ? 'hr' : 'hrs'}`
}

/** Formats a quick-pick increment button label, e.g. `+0.5 hrs`, `+1 hr`, `+2 hrs`. */
export function formatExtendDelta(delta: number): string {
  return `+${formatHours(delta)}`
}
