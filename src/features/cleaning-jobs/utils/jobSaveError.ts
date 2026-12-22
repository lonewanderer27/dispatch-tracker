/** An error from create_cleaning_job, with the Postgres error code it carries. */
export class JobSaveError extends Error {
  readonly code: string | undefined

  constructor(message: string, code: string | undefined) {
    super(message)
    this.name = 'JobSaveError'
    this.code = code
  }
}

const GENERIC = 'The job could not be saved. Try again.'
const CHECK_FORM = 'Check the form and try again.'
const ITEM_GONE = 'A chosen item is no longer available. Refresh the page and try again.'

// Postgres's own wording. The function's messages are plain English; anything that reads like this
// came from a table constraint and is not for the user. A uuid is never shown either.
const INTERNAL =
  /violates|constraint|relation|column|duplicate key|null value|invalid input syntax|date\/time field value out of range|range lower bound|[0-9a-f]{8}-[0-9a-f]{4}-/i

function isInternal(message: string): boolean {
  return INTERNAL.test(message)
}

/**
 * The message to show for an error from create_cleaning_job. The function raises its own plain
 * messages; those are shown as they are. Any other database wording is replaced with a sentence that
 * says what to do.
 */
export function jobSaveErrorMessage(
  error: unknown,
  action: 'create' | 'change' = 'create',
): string {
  if (!(error instanceof JobSaveError)) return GENERIC
  switch (error.code) {
    case '42501':
      return `You do not have permission to ${action} cleaning jobs.`
    case '22023':
    case '23505':
      return isInternal(error.message) ? CHECK_FORM : error.message
    case '23503':
      return isInternal(error.message) ? ITEM_GONE : error.message
    case '22003':
      return 'A number is too large. Check the form and try again.'
    case '22007':
      return 'A date or time is in the wrong format. Check the form and try again.'
    case '22008':
      return 'A date or time is out of range. Check the form and try again.'
    case '22P02':
      return 'A value is in the wrong format. Check the form and try again.'
    case '23502':
      return 'A required value is missing. Check the form and try again.'
    case '23514':
      return 'A value is outside the allowed range. Check the form and try again.'
    default:
      return GENERIC
  }
}
