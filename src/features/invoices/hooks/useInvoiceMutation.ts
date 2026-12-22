import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { isConflict } from '@/features/invoices/utils/rpcError'
import { supabase, type AppSupabaseClient } from '@/shared/supabase'

/**
 * A status change of one invoice (mark paid, unmark paid, void) as a mutation. A success reloads
 * every invoice query. A conflict (40001: the invoice changed since the screen loaded it) reloads
 * them too, so the screen shows what the invoice is now; the caller shows the message.
 */
export function useInvoiceMutation<TInput>(
  run: (client: AppSupabaseClient, input: TInput) => Promise<void>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TInput) => run(supabase, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] }),
      ])
    },
    onError: async (error) => {
      if (isConflict(error)) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
          queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] }),
        ])
      }
    },
  })
}
