import { describe, expect, it } from 'vitest'
import {
  CreateJobError,
  createJobErrorMessage,
} from '@/features/cleaning-jobs/utils/createJobError'

describe('createJobErrorMessage', () => {
  it('shows the function’s own plain messages as they are', () => {
    expect(
      createJobErrorMessage(
        new CreateJobError('A client with this name already exists for this company.', '23505'),
      ),
    ).toBe('A client with this name already exists for this company.')
    expect(
      createJobErrorMessage(new CreateJobError('Choose at least one cleaning type', '22023')),
    ).toBe('Choose at least one cleaning type')
  })

  it('replaces Postgres wording with a sentence that says what to do', () => {
    expect(
      createJobErrorMessage(
        new CreateJobError(
          'insert or update on table "cleaning_job_cleaning_types" violates foreign key constraint "x"',
          '23503',
        ),
      ),
    ).toBe('A chosen item is no longer available. Refresh the page and try again.')
  })

  it('never shows a uuid', () => {
    const message = createJobErrorMessage(
      new CreateJobError('Contact 3f2a1b2c-0000-4000-8000-000000000000 does not belong', '23503'),
    )
    expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/)
  })

  it('maps the permission error', () => {
    expect(
      createJobErrorMessage(new CreateJobError('new row violates row-level security', '42501')),
    ).toBe('You do not have permission to create cleaning jobs.')
  })

  it('maps numeric, format and missing-value errors', () => {
    expect(createJobErrorMessage(new CreateJobError('out of range', '22003'))).toMatch(/too large/)
    expect(createJobErrorMessage(new CreateJobError('bad uuid', '22P02'))).toMatch(/wrong format/)
    expect(createJobErrorMessage(new CreateJobError('null', '23502'))).toMatch(/missing/)
    expect(createJobErrorMessage(new CreateJobError('check', '23514'))).toMatch(/allowed range/)
  })

  it('falls back to a generic message for anything else', () => {
    expect(createJobErrorMessage(new CreateJobError('boom', 'XX000'))).toBe(
      'The job could not be saved. Try again.',
    )
    expect(createJobErrorMessage(new Error('network down'))).toBe(
      'The job could not be saved. Try again.',
    )
  })
})
