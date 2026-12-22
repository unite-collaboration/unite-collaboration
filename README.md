# unite collaboration

An open source workspace that brings tasks, documents, meetings, CRM and liquidity planning into one
tool, where people and agents work side by side.

> **Status:** early planning. The repository holds a working skeleton, no product features yet.
> Research and the draft plan are in [`docs/planning`](docs/planning) (in German).

## Repository

| Path                     | What it is                                  |
| ------------------------ | ------------------------------------------- |
| `apps/api`               | Backend: NestJS on Fastify                  |
| `apps/web`               | Client: React, Vite, Tailwind               |
| `apps/website`           | Public website: Astro                       |
| `apps/docs`              | User and self-hosting docs: Astro Starlight |
| `apps/macos`, `apps/ios` | Native shells, planned for phase 2          |
| `packages/contracts`     | Zod schemas shared by backend and client    |
| `docs/planning`          | Research, stack evaluation, plan            |

## Development

You need Node.js 22.23.4 or later, pnpm and Docker.

```bash
pnpm install
pnpm db:up   # Postgres with pgvector; nothing uses it yet
pnpm dev
```

| Service | URL                              |
| ------- | -------------------------------- |
| Web     | http://localhost:5173            |
| API     | http://localhost:3000/api/health |
| Website | http://localhost:4321            |
| Docs    | http://localhost:4322            |

Before pushing, run what CI runs: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
`pnpm format` fixes formatting and simple lint errors.

## License

[MIT](LICENSE) for now. A change is under discussion, see
[the stack evaluation](docs/planning/02-tech-stack.md#lizenz).
