# 0019 Compare-and-set updates for cleaning jobs

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-Job-List-Search-Sort-Notes-Show.md`
- Date: 2026-12-04
- Status: accepted

## Decision

A change made from the cleaning jobs list (status, cleaners, cleaning types) is a **narrow database function**, not a save of the whole job. Each function:

1. checks `has_permission('cleaning_jobs', 'update')`, the same rule as the edit screen (Admin and Super Admin only);
2. checks that the job still has what the user saw (the **expected** value passed in). If it does not, it raises `40001` and changes nothing, so a stale screen cannot overwrite a newer change;
3. checks the input (a status or type must exist, a job keeps at least one cleaning type, a new cleaner must work for the job's company), with the error codes below;
4. writes only the rows it changes, and returns nothing.

The client sends the expected value with the new one, and shows the database message when the call fails. A successful change invalidates every cleaning-jobs query (`cleaningJobKeys.all`), so the list reloads.

Current functions: `set_cleaning_job_status` (`0058`), `set_cleaning_job_cleaners` (`0059`), `set_cleaning_job_cleaning_types` (`0061`). `update_cleaning_job` (`0050`) remains the save for the edit screen, which changes every field of a job.

## Error codes

| SQLSTATE | Meaning                                                                               |
| -------- | ------------------------------------------------------------------------------------- |
| `42501`  | The user may not change cleaning jobs.                                                |
| `40001`  | The job changed since it was loaded (or no longer exists). The user reloads.          |
| `23503`  | A status, type or cleaner does not exist, or a cleaner does not work for the company. |
| `22023`  | Invalid input (a job keeps at least one cleaning type).                               |

## Why

- A list popup changes one thing; saving the whole form (`update_cleaning_job`) could overwrite other fields with values from a screen loaded earlier.
- Two dispatchers can use the list at once. The expected-value check makes the second change visible instead of silently winning.

## Consequences

- Each new list edit needs its own function, a pgTAP test for access, the expected-value check and the input rules, and a hook that invalidates `cleaningJobKeys.all`.
- The permission check is the existing `has_permission` rule. A User sees the tag, not the popup; the database still refuses the call.
- Reference lists that the list page loads (cleaners, statuses, types, links) use `liveMode: 'off'`. Refine's live subscriptions to the same resource cannot be added twice; see the plan's As built section.

## Related

- Plan: `.claude/plans/T3C-NNN-Job-List-Search-Sort-Notes-Show.md` (As built)
