# Dispatch Tracker

Dispatch tracker for The Tidy Team Cleaning: React 19, Vite, Ant Design 5, Refine, react-router 7 and a local-first Supabase stack (Docker).

## Prerequisites

- Node 24+, pnpm 10
- Docker (OrbStack or Docker Desktop) running. Local Supabase needs it.
- Deno 2, for the edge function tests (`brew install deno`, check with `deno --version`)
- Playwright Chromium, for the e2e tests. It is a separate browser download, installed in the setup below.

## Setup

```bash
pnpm install
pnpm exec playwright install chromium  # one-time browser download (repeat after a Playwright upgrade)
pnpm db:start                 # starts the local Supabase stack (first run pulls images)
pnpm exec supabase status     # copy API URL and anon key into .env.local
cp .env.example .env.local    # then fill VITE_SUPABASE_ANON_KEY
pnpm db:reset                 # applies migrations, loads supabase/seeds, regenerates types
pnpm dev                      # http://127.0.0.1:5173
```

Seeded local accounts (local only, never on a hosted project):

| Email                    | Password                  | Role        |
| ------------------------ | ------------------------- | ----------- |
| `admin@example.com`      | `admin-password-123`      | Admin       |
| `user@example.com`       | `user-password-123`       | User        |
| `superadmin@example.com` | `superadmin-password-123` | Super Admin |

A new sign-up must confirm its email address before it can sign in, and then has no role and sees nothing until a Super Admin gives one on the Users page. Locally the emails are not sent anywhere: read them in Mailpit at http://127.0.0.1:54324.

## Scripts

| Script                         | What it does                                               |
| ------------------------------ | ---------------------------------------------------------- |
| `pnpm dev`                     | Vite dev server                                            |
| `pnpm build`                   | Typecheck and production build                             |
| `pnpm typecheck`               | `tsc -b`                                                   |
| `pnpm lint`                    | ESLint (typed rules)                                       |
| `pnpm format` / `format:check` | Prettier                                                   |
| `pnpm test`                    | Vitest unit and component tests (offline, mocked Supabase) |
| `pnpm db:start` / `db:stop`    | Start or stop the local stack                              |
| `pnpm db:reset`                | Reset DB from migrations and seed, then regenerate types   |
| `pnpm db:types`                | Regenerate `src/types/database.types.ts`                   |
| `pnpm test:db`                 | pgTAP tests (`supabase test db`)                           |
| `pnpm test:fn`                 | Deno tests for the edge function (no network)              |
| `pnpm test:e2e`                | Playwright end-to-end tests                                |
| `pnpm test:all`                | Lint, typecheck, unit, db, fn and e2e                      |
| `pnpm docs:dev`                | Start the Astro Starlight end-user documentation site      |
| `pnpm docs:build`              | Build the Astro Starlight end-user documentation site      |
| `pnpm docs:serve`              | Preview the built Astro Starlight documentation site       |
| `pnpm docs:screenshots`        | Capture Starlight screenshots with Playwright              |

## More

- [AGENTS.md](AGENTS.md): conventions, code layout, the "add a new table" checklist, the e2e rules and the git workflow. It is the detailed guide for people and AI agents.
- [docs/deployment.md](docs/deployment.md): how a merge reaches UAT, the workflows, backups and restore, and what to do when something fails.
- [docs/architecture](docs/architecture): one numbered decision record per architecture change.
