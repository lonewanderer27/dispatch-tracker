import type { AppSupabaseClient } from '@/shared/supabase'

export interface SetCleanerHoursInput {
  cleanerId: string
  hours: number
  effectiveFrom: string
  effectiveTo: string | null
}

/**
 * Calls set_cleaner_hours (0086): sets a cleaner's allotted hours for [effectiveFrom, effectiveTo]
 * (or ongoing when effectiveTo is null), trimming or splitting overlapping periods in one
 * transaction. Throws the database error message when refused.
 */
export async function setCleanerHours(
  client: AppSupabaseClient,
  input: SetCleanerHoursInput,
): Promise<string> {
  const { data, error } = await client.rpc('set_cleaner_hours', {
    p_cleaner_id: input.cleanerId,
    p_hours: input.hours,
    p_effective_from: input.effectiveFrom,
    p_effective_to: input.effectiveTo ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}
