# unite collaboration

Open source workspace: tasks, documents, meetings, CRM, liquidity planning, with agents as
first-class participants. Read `docs/planning/03-plan.md` before proposing architecture; anything
marked open there is not decided.

## Commands

- `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (all from the root)
- Tests need Postgres: `pnpm db:up`
- `pnpm format` applies formatting and safe lint fixes
- One package only: `pnpm --filter @unite/api test`

## Conventions

- Code, comments, commits and `apps/docs` are in English. `docs/planning` is in German.
- ESM everywhere. Relative imports in `apps/api` and `packages/*` need the `.js` extension.
- API request and response shapes are Zod schemas in `packages/contracts`, used by both sides.
- In `apps/api`, import injected classes as values, not with `import type`: Nest reads them at runtime.
- Every change to an entity goes through `SyncService.push`, also from MCP. It is what keeps the feed
  order, the version history and idempotency correct. Never write to entity tables directly.
- After changing `apps/api/src/database/schema.ts`, run `pnpm --filter @unite/api db:generate` and
  commit the migration.
- Changes to sync need a test in `apps/api/test/sync.test.ts`. Try many random runs with
  `CHAOS_SEEDS=1,2,3 pnpm --filter @unite/api test`.
- The text of a document is a Yjs document. It travels as `edit` mutations through the same queue and
  feed. Never open a body without `EMPTY_BODY`: editors would each create their own root.
- One entry in the history is one stretch of work, see `joins` in `apps/api/src/sync/history.ts`.
- MIT license: do not copy code from GPL or AGPL projects, and do not use BlockNote's `xl-*` packages.
- Entities and their fields are fixed on purpose. Do not add custom fields.
- No TanStack libraries.
- Versions used by several packages go into the `catalog` in `pnpm-workspace.yaml`.

## Version constraints

- TypeScript stays on 6 until `@nestjs/swagger` and the Nest CLI support 7.
- pnpm stays on 11: when an older pnpm switches itself to 12, Turborepo cannot start it.
- Releases younger than one day are rejected (`minimumReleaseAge`). Pick an older version instead of
  adding an exception.

## Public repository

Never commit customer names, internal notes or real business data, including in fixtures.
