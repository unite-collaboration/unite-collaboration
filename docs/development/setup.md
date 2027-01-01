# Set up

Run unite from the source, change it, and test it.

You need [Node.js](https://nodejs.org) 22.23.4 or later, [pnpm](https://pnpm.io) 11 and Docker.

```bash
pnpm install
pnpm db:up   # Postgres, and a stand-in for the S3 bucket
pnpm build
pnpm dev
```

## Sign in

In development, a stand-in takes the place of Google. It asks who you want to be and lets you in without a password. To
try working together, sign in as somebody else in a private window. It works only on your own computer: with another
`PUBLIC_URL`, or in production, the server refuses to start with it.

To use the real Google, make [a client](../../apps/docs/src/content/docs/self-hosting/google.md) of your own with the redirect URI
`http://localhost:5173/api/session/google/callback`, and turn the stand-in off:

```bash
export GOOGLE_STAND_IN= GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… MEMBERS=you@gmail.com
pnpm dev
```

## Addresses

| Service | Address                            |
| ------- | ---------------------------------- |
| App     | `http://localhost:5173`            |
| API     | `http://localhost:3000/api/health` |
| Website | `http://localhost:4321`            |
| Docs    | `http://localhost:4322/docs/`      |

The API creates and updates its tables when it starts. Its settings for development are in
`apps/api/.env.development`.

## Check your work

```bash
pnpm format      # formatting and simple lint errors
pnpm lint
pnpm typecheck
pnpm test        # needs pnpm db:up
pnpm build
```

CI runs the same. For one package only, use `pnpm --filter @unite/api test`.

| You changed            | Also run                                                                         |
| ---------------------- | -------------------------------------------------------------------------------- |
| Sync                   | `CHAOS_SEEDS=1,2,3 pnpm --filter @unite/api test`, with a test in `sync.test.ts` |
| Deleting and restoring | `ALL_RELATIONS=1 pnpm --filter @unite/api test trash`                            |
| The database schema    | `pnpm --filter @unite/api db:generate`, and commit the migration                 |

## Website and documentation

```bash
pnpm build:site
```

builds both into `apps/website/dist`, with the documentation in `docs/`. The folder can be put on any web server. Set
`SITE_URL` to its address, so that links to it can be complete, and `SITE_BASE` if it is not at the top of that address.
On `main`, `.github/workflows/pages.yml` puts it on GitHub Pages. For an address of its own, set both as variables of the repository.

- The **documentation** is Markdown in `apps/docs/src/content/docs`. The build fails if a link inside it leads nowhere.
- The **website** shows parts of the real app. They are imported from `apps/web`, and talk to a small server in memory in
  `apps/website/src/demo`. If you change a component, it changes on the website as well.
- The **pictures** in both are photographs of the real app, with the window of macOS and the tabs of iOS, and the demo in it, always on the same
  invented day. GitHub takes them on a Mac: start the workflow _Pictures_ when the app looks different, and then fetch them with
  `pnpm --filter @unite/website shots`, or with names such as `mac-tasks`. What is on them is in `apps/website/scripts/shots.json`.
  The story on the start page points to places in these pictures, see `apps/website/src/content/story.ts`: scroll through it when they are new.
  The assets in the demo are drawn beforehand, by `apps/website/scripts/assets.mjs`, with the examples in `packages/kit/library`.
  `shots cards` makes the pictures for sharing a page, and `shots readme` those of the README. These two need Playwright and
  `pnpm --filter @unite/website dev`.

## Contribute

Rules for the code are in
[`CLAUDE.md`](https://github.com/unite-collaboration/unite-collaboration/blob/main/CLAUDE.md), for people and agents alike.
Three matter most:

- Never commit names of customers, internal notes or real business data, also not in tests.
- unite has the MIT license. Do not copy code from projects with the GPL or AGPL.
- Everything has to work without an AI service.
