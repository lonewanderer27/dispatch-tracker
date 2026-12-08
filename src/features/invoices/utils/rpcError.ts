/**
 * A database refusal with its SQLSTATE code (0019, 0022): `42501` no permission, `40001` the invoice
 * changed since it was loaded, `22023` invalid input. The message is written for the user.
 */
export class RpcError extends Error {
  readonly code: string | undefined

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'RpcError'
    this.code = code
  }
}

/** Throws the Supabase error as an RpcError, keeping its code. Does nothing when there is none. */
export function throwIfError(error: { message: string; code?: string } | null): void {
  if (error) throw new RpcError(error.message, error.code)
}

/** True when the invoice changed since it was loaded (40001): the screen must reload. */
export function isConflict(error: unknown): boolean {
  return error instanceof RpcError && error.code === '40001'
}

/** The message to show for any failure. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback
}
