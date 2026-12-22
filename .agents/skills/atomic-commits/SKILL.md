---
name: atomic-commits
description: >-
  Analyze staged and unstaged changes, split them into logical atomic commits
  following Conventional Commits and repository rules, present the commit plan
  for approval, and create the commits after confirmation. Use when the user
  asks to commit changes, split work into atomic commits, or triggers
  /atomic-commits.
---

# Atomic Conventional Commits

Group pending repository changes into clean, single-concern commits that follow
the Conventional Commits specification and `AGENTS.md`, get user approval on
the plan, and then stage, verify, and commit each group explicitly.

## Commit Standard

Follow `AGENTS.md` and Conventional Commits (`type(scope): description`):

- **Subject line**: `type(scope): description`, **72 characters or fewer**.
  - Lowercase `type` and `scope`, one space after `:`.
  - Imperative `description` starting lowercase (proper nouns keep capitals), no
    trailing period.
- **Types**: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `build`.
- **Scopes** (from `AGENTS.md`):
  - `web` (`src/`)
  - `db` (`supabase/migrations/`, `supabase/seeds/`, `supabase/tests/`)
  - `functions` (`supabase/functions/`)
  - `e2e` (`e2e/`)
  - `agents` (`AGENTS.md`, `.agents/skills/`)
  - `plans` (`.agents/plans/`)
  - Use a concise lowercase scope only when changes fall outside these paths
    (for example `ci` or `docs` if applicable, matching recent `git log`).
- **Body** (optional): wrapped at 72 characters; explain _why_, not _what_.
- **Footers**:
  - `Refs: <TICKET>[, <TICKET>]` when ticket IDs apply (check branch name,
    matching `.agents/plans/<TICKET>-*.md`, or ask if unclear).
  - `Co-Authored-By: <Model Name> <vendor noreply address>` on agent-authored
    commits, naming the model actually writing the commit (not the tool).

## Atomicity Rules

- **One concern per commit**: never mix unrelated fixes, refactors, features,
  or different plan phases in one commit.
- **Separate code and tests**: place production code and its corresponding
  tests in separate commits unless the user asks to squash a small pair.
- **Dependency order**: order commits so prerequisites land first (e.g.
  `db` -> `functions` -> `web` -> `test` -> `docs`/`plans`).
- **Explicit staging only**: never run `git add -A` or `git add .`. Stage
  explicit file paths (or individual hunks if one file mixes concerns).
- **Never commit local/sensitive files**: exclude `.env*` (except
  `.env.example`), `e2e/.auth/`, `.claude/pr/`, and untracked plan files from
  other tickets unless explicitly requested.

## Workflow

### 1. Inspect the working tree and context

Run read-only git checks first:

- `git status --short`
- `git branch --show-current`
- `git diff --stat` and `git diff --cached --stat`
- `git diff` (and read new untracked files relevant to the work)
- `git log -n 10 --format="%h %s"`

Check `.agents/plans/` for a matching plan (its **Conventional commits** section
may already specify commit boundaries, subjects, and `Refs:`).

### 2. Design the atomic commit plan

Partition all relevant changes into ordered commits:

1. Identify each distinct concern and assign it a `type(scope)`.
2. Split implementation changes from test changes into separate commits.
3. Flag any file that mixes two concerns so it can be staged by hunk, and note
   any untracked/local files that will remain unstaged.
4. Draft each commit's exact subject (verify `<= 72` characters), optional body,
   and footers.
5. Note the checks that should pass for the touched scopes (e.g.
   `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
   `pnpm test:db`, `pnpm test:fn`).

### 3. Propose the plan and wait for approval

Present the plan clearly before running `git commit`:

```text
Proposed atomic commits (branch: <branch>):

1. <type(scope): description> (XX/72 chars)
   Files:
   - path/to/file1
   - path/to/file2
   Footer: Refs: ... / Co-Authored-By: ...

2. <test(scope): description> (XX/72 chars)
   Files:
   - path/to/file1.test.ts
   Footer: Refs: ... / Co-Authored-By: ...

Excluded / left unstaged:
- path/to/excluded (reason)

Planned checks: <commands>
```

Ask the user to approve or adjust the commit split, messages, and checks. Do
not stage or commit until the user confirms.

### 4. Stage, verify, and commit in order

Once approved, process one commit at a time:

1. Ensure the index only contains files for the current commit (if prior staged
   files belong to later commits, unstage them with `git reset` first).
2. Stage explicit paths with `git add -- <paths...>` (or stage specific hunks
   when splitting a file).
3. Run `git diff --cached --stat` and confirm only the approved files/hunks are
   staged and no secrets or `.env*` files slipped in.
4. Run formatting/lint/checks on the touched files (note: workspace checks run
   against files on disk, so if later commits have dependent edits on disk,
   note that and ensure the full suite passes once all commits are created).
5. Commit using `git commit` with the approved subject, body, and footers. Never
   use `--no-verify` or `--amend` unless explicitly requested.

### 5. Final verification and summary

After the last commit in the plan:

- Run the agreed verification command(s) (e.g. `pnpm format:check`, `pnpm lint`,
  `pnpm typecheck`, `pnpm test`).
- Run `git log -n <count> --stat` and `git status --short`.
- Report each created commit hash and subject, the check results, and any
  files intentionally left unstaged.
