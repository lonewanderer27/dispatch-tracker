import type { ClientProperty } from '@/types/db'

/** The URL param that holds the chosen property id, or `new` while a property is being added. */
export const PROPERTY_PARAM = 'property'
export const NEW_PROPERTY_PARAM = 'new'

export type PropertySelection =
  { mode: 'add' } | { mode: 'edit'; property: ClientProperty } | { mode: 'empty' }

/**
 * What the Properties section shows. `new` is add mode. Otherwise the property with that id, and when
 * the param is missing or matches nothing, the first property. A client with none is `empty`.
 */
export function resolveSelection(
  param: string | null,
  properties: ClientProperty[],
): PropertySelection {
  if (param === NEW_PROPERTY_PARAM) return { mode: 'add' }
  const property = properties.find((candidate) => candidate.id === param) ?? properties[0]
  return property ? { mode: 'edit', property } : { mode: 'empty' }
}
