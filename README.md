<img src="docs/brand/mark.png" alt="" width="96">

# unite collaboration

An open source workspace that brings tasks, documents, meetings, CRM and liquidity planning into one
tool, where people and agents work side by side.

> **Status:** early development. The core works: people and agents share tasks, projects, documents,
> meetings, contacts, opportunities, proposals, payments, private conversations and files, live and offline,
> with a history that shows who changed what and a search across all of it. What comes
> next is in [`docs/planning`](docs/planning) (in German).

## Try it

You need Docker and an S3 bucket for files.

```bash
cp deploy/.env.example deploy/.env   # then fill it in
docker compose -f deploy/compose.yaml up -d --build --wait
```

Open http://localhost:3000 and sign in with Google. How to
[connect Google](apps/docs/src/content/docs/self-hosting/google.md) is in the guide. To run it for others, read the
[self-hosting guide](apps/docs/src/content/docs/self-hosting/install.md). To let an agent work with you, read
[Connect an agent](apps/docs/src/content/docs/agents/connect.md).

## Repository

| Path                     | What it is                                   |
| ------------------------ | -------------------------------------------- |
| `apps/api`               | Backend: NestJS on Fastify                   |
| `apps/web`               | Client: React, Vite, Tailwind                |
| `apps/website`           | Public website: Astro, with parts of the app |
| `apps/docs`              | Documentation: Astro Starlight               |
| `apps/macos`, `apps/ios` | Native shells, planned for phase 2           |
| `packages/contracts`     | Zod schemas shared by backend and client     |
| `packages/sync`          | Offline-first client: local copy and queue   |
| `deploy`                 | Compose file for self-hosting                |
| `docs/planning`          | Research, stack evaluation, plan             |

## Development

You need Node.js 22.23.4 or later, pnpm and Docker.

```bash
pnpm install
pnpm db:up   # Postgres, and a stand-in for the S3 bucket
pnpm build
export GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… MEMBERS=you@gmail.com
pnpm dev
```

Signing in needs a [Google client](apps/docs/src/content/docs/self-hosting/google.md) of your own, with
`http://localhost:5173/api/session/google/callback` as its redirect URI.

The API creates and updates its tables when it starts. It needs `DATABASE_URL` and the `S3_` settings;
the values for `pnpm db:up` are in [`apps/api/.env.development`](apps/api/.env.development). Tests use
the same services, with a temporary database.

| Service | URL                              |
| ------- | -------------------------------- |
| Web     | http://localhost:5173            |
| API     | http://localhost:3000/api/health |
| Website | http://localhost:4321            |
| Docs    | http://localhost:4322/docs/      |

Before pushing, run what CI runs: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
`pnpm format` fixes formatting and simple lint errors.

`pnpm build:site` builds the website, with the documentation in `docs/`, into `apps/website/dist`. More about
the code is in [Development](apps/docs/src/content/docs/development).

## License

[MIT](LICENSE).
