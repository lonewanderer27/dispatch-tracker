import type {
  BaseRecord,
  CreateParams,
  CreateResponse,
  UpdateParams,
  UpdateResponse,
} from '@refinedev/core'
import { dataProvider, liveProvider } from '@refinedev/supabase'
import { duplicateMessage } from '@/app/providers/duplicateMessages'
import { supabase } from '@/shared/supabase'

// @refinedev/supabase is loosely typed (SupabaseClient<any, any, any>).
// Cast once here at the provider boundary so the rest of the app stays typed.
type RefineSupabaseClient = Parameters<typeof dataProvider>[0]
const client = supabase as unknown as RefineSupabaseClient

/**
 * A save that breaks a duplicate rule (a client or contact that already exists) is shown as a plain
 * sentence, on every screen, instead of the database's wording. Any other error is passed on as it is.
 */
function explainDuplicate(error: unknown): never {
  const message = duplicateMessage(error)
  if (message === undefined) throw error
  throw Object.assign(new Error(message), { statusCode: 409 })
}

const base = dataProvider(client)

export const refineDataProvider: typeof base = {
  ...base,
  create: <TData extends BaseRecord = BaseRecord, TVariables = unknown>(
    params: CreateParams<TVariables>,
  ): Promise<CreateResponse<TData>> =>
    base.create<TData, TVariables>(params).catch(explainDuplicate),
  update: <TData extends BaseRecord = BaseRecord, TVariables = unknown>(
    params: UpdateParams<TVariables>,
  ): Promise<UpdateResponse<TData>> =>
    base.update<TData, TVariables>(params).catch(explainDuplicate),
}
export const refineLiveProvider = liveProvider(client)
