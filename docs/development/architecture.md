# Architecture

What the parts are, and what each is responsible for.

unite is one server process, a Postgres database and an S3 bucket. There is no queue, no cache and no second service.

```text
 browser                           server                      storage
┌────────────────────────┐        ┌──────────────────┐       ┌──────────┐
│ apps/web               │        │ apps/api         │ ────► │ Postgres │
│   packages/sync ───────┼─ HTTP ─┤   sync           │       └──────────┘
│   copy in IndexedDB    │  WS    │   MCP            │       ┌──────────┐
└────────────────────────┘        │   files, search  │ ────► │ S3       │
 agents ───────────────── MCP ────┤                  │       └──────────┘
                                  └──────────────────┘
```

## Packages

| Path                 | What it is                                                                          |
| -------------------- | ----------------------------------------------------------------------------------- |
| `packages/contracts` | Zod schemas of everything that is sent, and rules that both sides must follow alike |
| `packages/sync`      | The client without any looks: copy, queue, presence. Knows nothing about React      |
| `apps/api`           | The server, with NestJS on Fastify. Also delivers the app                           |
| `apps/web`           | The app, with React, Vite, Tailwind and shadcn                                      |
| `apps/apple`         | The app for iOS and macOS: a shell in Swift around `apps/web`                       |
| `apps/website`       | The website, with Astro and parts of the app                                        |
| `apps/docs`          | This documentation, with Starlight                                                  |

## The server

| Folder                          | Responsible for                                                       |
| ------------------------------- | --------------------------------------------------------------------- |
| `sync`                          | Every change to a record, the feed, the history, and who can see what |
| `accounts`                      | Signing in with Google and others, who can join, devices              |
| `actors`                        | People and agents, and who sends a request                            |
| `mcp`                           | The tools of agents. They go through `sync` like everybody else       |
| `agents`                        | Calling the Claude of a person                                        |
| `documents`                     | Texts as blocks, for agents                                           |
| `files`                         | Content in S3, and reading what is in it                              |
| `search`                        | The index of words, and the language model                            |
| `assets`                        | Templates, design systems, and drawing PDFs with them                 |
| `live`                          | The WebSocket, and who is where                                       |
| `notifications`, `push`, `mail` | What goes to people, and how                                          |
| `background`                    | Work that takes longer                                                |

Every change goes through `SyncService.push`, no matter where it comes from. That keeps the order of the feed, the
history and the protection against doubles in one place.

### Work that takes longer

Reading a PDF or running the language model happens in a process of its own, so that a crash there does not take the
server along. What has to be done is always read from the database. A restart therefore loses nothing.

### Code from strangers

A template is React code that a member has uploaded, and it runs on the server. Three walls are around it:

1. **Preparing** (`assets/prepare.ts`): esbuild puts the files together, with a file system that contains only the uploaded ones. Pictures are drawn anew. Nothing is run.
2. **The machine** (`packages/kit/src/engine/machine.ts`): QuickJS as WebAssembly, with a limit for time and memory. It has the kit, the design system and
   the template, and gets one JSON text. It answers with one JSON text: the tree of what is on the pages.
3. **The painter** (`paint.ts`): believes nothing of that tree. It takes only the elements and styles it knows, counts them, and gives them to react-pdf. All of it runs in a
   process without secrets, which may only read the program itself (`node --permission`) and is ended when it takes too long.

A **release** is a set of files that never changes, named by its hash, together with the release of its design system. An asset keeps the hash it was made with. That is why
the same config gives the same file years later.

unite comes without templates. Those in `packages/kit/library` are for the tests and the demo. Only the neutral layout of an invoice and a proposal is built in
(`assets/built-in.service.ts`), made ready by `pnpm --filter @unite/kit build`. To see one:
`node packages/kit/scripts/look.mjs plain/invoice --out <folder>`. The tests draw each of them empty, with its example, in both languages and as full as possible.

## The app

| Folder          | What is in it                                                   |
| --------------- | --------------------------------------------------------------- |
| `pages`         | One file per place in the app                                   |
| `components`    | How things look                                                 |
| `components/ui` | From shadcn, unchanged                                          |
| `hooks`         | How things behave. Every `use-*.ts`                             |
| `lib`           | Everything without React state: addresses, names, lists, fields |

Forms and tables read from the contracts which fields a record has. A new field therefore appears by itself on the
page of the record.

## The database

One table, `entity`, has what all records share: version, dates, who may see it, and its number in the feed. Each type
has a table of its own for its fields. Postgres checks once more what the contracts promise, with real foreign keys
and limits.

## Why it is like this

The research behind these decisions is in
[`docs/planning`](https://github.com/unite-collaboration/unite-collaboration/tree/main/docs/planning), in German.
