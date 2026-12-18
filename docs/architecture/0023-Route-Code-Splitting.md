# 0023 Route code splitting

- Ticket: T3C-P69
- Plan: `.claude/plans/T3C-P69-Code-Split-Optimization.md`
- Date: 2026-12-19
- Status: accepted

## Decision

Each feature's `routes.tsx` loads its page components on demand with `React.lazy`, while keeping the exported `resource` metadata eager so the sidebar renders immediately on app startup.

- Each page keeps its named export; `routes.tsx` maps it to `{ default: m.<Page> }` inside `lazy(() => import(...).then(...))`.
- `src/app/App.tsx` wraps `<RoleOutlet />` in a single `<Suspense>` boundary whose fallback is a centred antd `<Spin size="large" />`, keeping the `ThemedLayout` sidebar and `AppHeader` visible during chunk loads.
- `CanAccess` wrappers, `Navigate` fallbacks, auth routes (`/login`, `/register`, `/forgot-password`, `/update-password`), and `RoleOutlet` stay eager.
- Route unit tests wrap `<Routes>` in `<Suspense fallback={null}>` and await `screen.findByRole(...)`.

## Why

- Importing all 34 page components across 12 features eagerly bundled every screen into a single >2.3 MB entry chunk, slowing initial parse and evaluation even when visiting one route.
- Splitting at `routes.tsx` preserves the feature-folder architecture ([0008](0008-Feature-Folders.md)) without requiring default exports or touching page components.

## Consequences

- Every new page added to a `src/features/<feature>/routes.tsx` must be imported via `React.lazy`, not a static import.
- Route tests that render a `FeatureModule.routes` tree must wrap `<Routes>` in `<Suspense>` and await `findBy*` queries for page content.
