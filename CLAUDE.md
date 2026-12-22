# unite collaboration

Open source workspace: tasks, documents, meetings, CRM, liquidity planning, with agents as
first-class participants. Read `docs/planning/03-plan.md` before proposing architecture; anything
marked open there is not decided.

## Commands

- `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (all from the root)
- `pnpm format` applies formatting and safe lint fixes
- One package only: `pnpm --filter @unite/api test`

## Conventions

- Code, comments, commits and `apps/docs` are in English. `docs/planning` is in German.
- ESM everywhere. Relative imports in `apps/api` and `packages/*` need the `.js` extension.
- API request and response shapes are Zod schemas in `packages/contracts`, used by both sides.
- In `apps/api`, import injected classes as values, not with `import type`: Nest reads them at runtime.
- Versions used by several packages go into the `catalog` in `pnpm-workspace.yaml`.

## Version constraints

- TypeScript stays on 6 until `@nestjs/swagger` and the Nest CLI support 7.
- pnpm stays on 11: when an older pnpm switches itself to 12, Turborepo cannot start it.
- Releases younger than one day are rejected (`minimumReleaseAge`). Pick an older version instead of
  adding an exception.

## Public repository

Never commit customer names, internal notes or real business data, including in fixtures.
