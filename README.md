# unite collaboration

An open source workspace that brings tasks, documents, meetings, CRM and liquidity planning into one
tool, where people and agents work side by side.

> **Status:** early development. The core works: data model, offline sync, version history, live
> presence and an MCP server, with a small task board on top. Everything else is planned in
> [`docs/planning`](docs/planning) (in German).

## Try it

You need Docker.

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/.env
docker compose -f deploy/compose.yaml up -d --build --wait
docker compose -f deploy/compose.yaml exec app node dist/cli.js add-human "Your name"
```

Open http://localhost:3000 and sign in with the printed token. To run it for others, read the
[self-hosting guide](apps/docs/src/content/docs/self-hosting.md). To let an agent work with you, read
[Connect an agent](apps/docs/src/content/docs/agents.md).

## Repository

| Path                     | What it is                                  |
| ------------------------ | ------------------------------------------- |
| `apps/api`               | Backend: NestJS on Fastify                  |
| `apps/web`               | Client: React, Vite, Tailwind               |
| `apps/website`           | Public website: Astro                       |
| `apps/docs`              | User and self-hosting docs: Astro Starlight |
| `apps/macos`, `apps/ios` | Native shells, planned for phase 2          |
| `packages/contracts`     | Zod schemas shared by backend and client    |
| `packages/sync`          | Offline-first client: local copy and queue  |
| `deploy`                 | Compose file for self-hosting               |
| `docs/planning`          | Research, stack evaluation, plan            |

## Development

You need Node.js 22.23.4 or later, pnpm and Docker.

```bash
pnpm install
pnpm db:up   # Postgres
pnpm build
pnpm --filter @unite/api cli add-human "Your name"
pnpm dev
```

The API creates and updates its tables when it starts. It uses the database from `pnpm db:up` unless
`DATABASE_URL` says otherwise. Tests need that database too, and create a temporary one next to it.

| Service | URL                              |
| ------- | -------------------------------- |
| Web     | http://localhost:5173            |
| API     | http://localhost:3000/api/health |
| Website | http://localhost:4321            |
| Docs    | http://localhost:4322            |

Before pushing, run what CI runs: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
`pnpm format` fixes formatting and simple lint errors.

## License

[AGPL-3.0](LICENSE). You may use, change, host and sell unite. If you distribute a changed version or
let others use it over a network, you must offer them its source code under the same license.
