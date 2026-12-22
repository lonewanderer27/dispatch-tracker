import { describe, expect, it } from 'vitest'
import { JobSaveError, jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'

describe('jobSaveErrorMessage', () => {
  it('shows the function’s own plain messages as they are', () => {
    expect(
      jobSaveErrorMessage(
        new JobSaveError('A client with this name already exists for this company.', '23505'),
      ),
    ).toBe('A client with this name already exists for this company.')
    expect(
      jobSaveErrorMessage(new JobSaveError('Choose at least one cleaning type', '22023')),
    ).toBe('Choose at least one cleaning type')
  })

  it('replaces Postgres wording with a sentence that says what to do', () => {
    expect(
      jobSaveErrorMessage(
        new JobSaveError(
          'insert or update on table "cleaning_job_cleaning_types" violates foreign key constraint "x"',
          '23503',
        ),
      ),
    ).toBe('A chosen item is no longer available. Refresh the page and try again.')
  })

  it('never shows a uuid', () => {
    const message = jobSaveErrorMessage(
      new JobSaveError('Contact 3f2a1b2c-0000-4000-8000-000000000000 does not belong', '23503'),
    )
    expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/)
  })

  it('maps the permission error', () => {
    expect(
      jobSaveErrorMessage(new JobSaveError('new row violates row-level security', '42501')),
    ).toBe('You do not have permission to create cleaning jobs.')
  })

  it('says "change" for a refused edit', () => {
    expect(jobSaveErrorMessage(new JobSaveError('x', '42501'), 'change')).toBe(
      'You do not have permission to change cleaning jobs.',
    )
  })

  it('maps numeric, format and missing-value errors', () => {
    expect(jobSaveErrorMessage(new JobSaveError('out of range', '22003'))).toMatch(/too large/)
    expect(jobSaveErrorMessage(new JobSaveError('bad date', '22007'))).toMatch(/wrong format/)
    expect(
      jobSaveErrorMessage(new JobSaveError('date/time field value out of range', '22008')),
    ).toMatch(/out of range/)
    expect(
      jobSaveErrorMessage(
        new JobSaveError(
          'range lower bound must be less than or equal to range upper bound',
          '22023',
        ),
      ),
    ).toBe('Check the form and try again.')
    expect(jobSaveErrorMessage(new JobSaveError('bad uuid', '22P02'))).toMatch(/wrong format/)
    expect(jobSaveErrorMessage(new JobSaveError('null', '23502'))).toMatch(/missing/)
    expect(jobSaveErrorMessage(new JobSaveError('check', '23514'))).toMatch(/allowed range/)
  })

  it('falls back to a generic message for anything else', () => {
    expect(jobSaveErrorMessage(new JobSaveError('boom', 'XX000'))).toBe(
      'The job could not be saved. Try again.',
    )
    expect(jobSaveErrorMessage(new Error('network down'))).toBe(
      'The job could not be saved. Try again.',
    )
  })
})
