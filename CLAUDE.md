# unite collaboration

Open source workspace: tasks, documents, meetings, CRM, invoices and finance, with agents as
first-class participants. Read `docs/planning/03-plan.md` before proposing architecture; anything
marked open there is not decided.

## Commands

- `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (all from the root)
- Tests need Postgres and a stand-in for S3: `pnpm db:up`
- `pnpm format` applies formatting and safe lint fixes
- One package only: `pnpm --filter @unite/api test`
- `git push && apps/apple/scripts/results.sh` builds and tests the app for iOS and macOS at GitHub and fetches pictures of
  every step into `apps/apple/build/results`, if something in `apps/apple` has changed. Works without a Mac, also in a cloud session.
- `pnpm --filter @unite/website... run build && pnpm --filter @unite/website looks` opens every page in every size of `DESIGN.md`, with the demo: nothing may break or scroll
  sideways. Pictures are in `apps/website/looks/pictures`. What needs no app is checked there, not in `apps/apple/UITests`: it takes two minutes and no Mac. A new page needs a line in `pages.test.ts`.
- `swift test --package-path apps/apple/Listening` tests what the app does with a recording. Works on Linux. The models themselves are tested at GitHub
  (`listening.yml`): the lines with `▸` in its log say how well they understood.
- `pnpm build:site` builds website and docs into `apps/website/dist`

## Conventions

- Code, comments, commits and `apps/docs` and `docs/development` are in English. `docs/planning` is in German.
- ESM everywhere. Relative imports in `apps/api` and `packages/*` need the `.js` extension.
- API request and response shapes are Zod schemas in `packages/contracts`, used by both sides.
- In `apps/api`, import injected classes as values, not with `import type`: Nest reads them at runtime.
- Every change to an entity goes through `SyncService.push`, also from MCP. It is what keeps the feed
  order, the version history and idempotency correct. Never write to entity tables directly.
- After changing `apps/api/src/database/schema.ts`, run `pnpm --filter @unite/api db:generate` and
  commit the migration.
- Changes to sync need a test in `apps/api/test/sync.test.ts`. Try many random runs with
  `CHAOS_SEEDS=1,2,3 pnpm --filter @unite/api test`. Changes to deleting
  and restoring also need `ALL_RELATIONS=1 pnpm --filter @unite/api test trash`, which tries every order.
- The text of a document is a Yjs document. It travels as `edit` mutations through the same queue and
  feed. Never open a body without `EMPTY_BODY`: editors would each create their own root.
- A record can have several texts: a meeting has `preparation`, `notes` and `result`, see `textParts` in
  `packages/contracts/src/texts.ts`. All are in one Yjs document. A mention in one of them is a node with a type and an id. The server keeps a
  `reference` of the kind `mentioned` for each: never create or delete one of those by hand. Messages and comments are plain text: a record in them is
  `[Title](unite:task/<id>)`, see `record-links.ts`, without a `reference`, because a conversation is private. Where only words fit, use `inWords`.
- A transcript is a record of its own, and never loaded or answered along with its meeting. What is corrected or deleted there is
  gone for good, also from the history. Nothing may keep a copy of it.
- Which settings are refused at the start, and which are only warned of, is decided in `apps/api/src/settings.ts`: an update must not stop a server that worked. Headers of
  all answers, and how much a stranger may send, are in `protection.ts`. A record never has the id of a member, which is an `audience`.
- A secret that has to be sent somewhere, so that a hash is not enough, goes into the database only through `encryption.ts`, and is in its `everySecret`.
- Pictures, films and sounds from other addresses load only after a click (`outside-media.tsx`): an address can carry away what an agent was talked into writing.
- What a step needs before it can be made is decided only in `requirements.ts`. In the app, change a status, a stage or a
  person through `useChange`: `Questions` asks for what is missing.
- What comes from elsewhere has an `externalId` and an `importId`, see `mcp/import-tools.service.ts`, and for a
  whole file `mcp/import-file.service.ts`. It tells nobody and calls no agent.
  An invited member gets no access by that: `MEMBERS` alone decides.
- What follows from other records is worked out and has no field: the next step of an opportunity (`lib/opportunities.ts`), what came of
  a meeting, who is behind an idea (`lib/statements.ts`), when a task is to be done (`timeOfTask`),
  that a meeting was held (`stepOfMeeting`), when somebody was last met (`lib/contacts.ts`).
- How entities depend on each other when something is deleted is decided only in
  `packages/contracts/src/relations.ts`. A new field with an id needs an entry there and a matching foreign
  key. Nothing may ever be impossible to delete because something else points to it. The one thing that has to stay is an issued invoice, for seven years. Only a `part` may require
  its link: everything else stands on its own, and whatever can belong to a company can belong to a contact.
- Who can see something is decided only in `apps/api/src/sync/visibility.ts`. Everything that reads or writes
  entities takes a reader and uses `isVisibleTo`, and gets a check in `apps/api/test/conversations.test.ts`.
  An `audience` is set when something is created and never changes.
- Every device has a copy of what its person can see. When access ends or somebody signs out, `removeCopy` deletes it.
  Whatever new is stored on the device has to go with it. Scripts from elsewhere are refused (`app.ts`).
- People sign in with Google, Microsoft or one more that speaks OpenID Connect: all about them is in `accounts/providers.ts`. Who can join is decided only in `accounts/members.ts` from `MEMBERS`: a company
  counts by what the provider vouches for, never by the address alone. Whoever it does not name any more is signed out when the server starts (`endFormerMembers`), unless that would be everybody. A person is their `identity` at a provider, not their address: only they themselves can connect a second one.
  Everything about accounts is in `apps/api/src/accounts`, takes `lockAccounts` first, and needs a test (`accounts`,
  `sign-in`), with `test/google.ts` in place of the providers. They say who somebody is and nothing more: never ask for another scope, and keep no access.
  Links are built from `PUBLIC_URL`, never from a request.
- unite reads no emails and no calendars. What somebody wants done with them is an automation for their own Claude, which has connectors of its own.
- Everybody has one agent of their own, of any provider in `agentProviders` (`packages/contracts/src/agent.ts`). How each is woken is only in `agents/webhook.ts`: a new one needs an entry there, its
  steps in `agent-settings.tsx`, and a test in `agent-providers`. It is called by its name (`callsAgent`), which its person chooses: never look for `@claude`, and never write _Claude_ in the app
  where the agent of somebody is meant. Below, _Claude_ stands for all of them. Whoever cannot ask for access (Gemini, Mistral) gets it with each call, for two hours (`agents/tokens.ts`).
- Claude and ChatGPT come in through OAuth, only if somebody who is signed in agrees (`agents/grants.service.ts`), and what it gets
  opens only routes with `@ForAgents()`. Which programs may ask is decided only in `agents/clients.ts`. Every change
  needs a test in `grants`.
- What goes into an inbox is sent by `notifications/alerts.service.ts`, and so is every message, only to devices (`message_alert`): never by email, and not to whoever reads it within `READING_MS`.
  Its notification has the id of the `participant`, which `api/inbox` and `/inbox/<id>` understand as well. Emails contain titles, never what somebody
  wrote. A new kind of device is a `Channel` in `apps/api/src/push`. Apple can read what it
  delivers, so it gets only who did what.
- Invoices are kept correct only in `apps/api/src/sync/invoices.ts`: numbers without gaps, given by the server when an invoice is issued, and nothing that changes after
  that. What the law wants on one is decided only in `gapsOf` (`packages/contracts/src/invoicing.ts`), used by the page, the server and agents. The PDF and the
  electronic invoice inside it (`apps/api/src/invoices`) are made from `issued`, never from the records of today. A proposal is made from today, or from a version that was sent: `sync/proposals.ts` keeps each and counts up once after sending, unless people have set the `version` themselves, with a test in `proposals`. Both are drawn with a template, see below, and shown in the app as pictures (`pages.ts`): iOS shows only the first page of a PDF inside of a page.
  What somebody has uploaded may leave something out, so `missingOn` reads the pages of an invoice, and the template of unite takes over. A change there needs a test in `invoices`
  and has to pass a validator for EN 16931 and PDF/A-3, such as Mustang.
- An `asset` is a PDF: a `template` (React code that takes a config), filled in, mostly about a record. No AI draws anything, and the same config always gives the same file. A template belongs to one
  `design_system` for good: they have no common contract and are never exchanged. There is no editor for either: they are files, uploaded as a ZIP or by an agent.
  Code from others runs only in `packages/kit/src/engine/machine.ts` (QuickJS), called only through `assets/drawing.service.ts` in a process of its own, and nothing that comes out is believed before `paint.ts`
  has looked at it. Never run it elsewhere, not even in the browser, and give it nothing it could carry away. Every change there needs a test in `packages/kit/test/sandbox.test.ts`.
  Files of a `release` never change and are named by their hash. An asset keeps its release until somebody takes over a new one (`refresh`), and its file once it is `final`. It is a draft or final, nothing in between: somebody says so, because unite sends nothing itself, and any number can be final. What an asset may change is decided only in `sync/assets.ts`.
  A record has any number of assets, an invoice as well. Which one is the PDF of an invoice or a proposal is said by its `layoutId`, never guessed from what is there. That one is never made final: it is kept when the invoice is issued, or with each version of the proposal.
  What does not fit is a problem at its field: never shrink or cut words.
- unite brings no templates and no design systems: a workspace starts without any, and nothing may offer ready-made ones, not in the app, not through MCP and not on the website. Only the neutral
  layout of an invoice and a proposal is built in (`assets/built-in.service.ts`), and never appears as a template.
  A logo and colours come only from a design system: the settings have none, and the neutral layout neither. Those in `packages/kit/library` are for the tests, the demo and its pictures.
  How to make one is in `GUIDE.md` there, which agents read as well: its examples are tested. Look at each change with
  `node packages/kit/scripts/look.mjs <design>/<name> --out <folder>`: the tests draw all of them empty, with their example and as full as possible, but do not see whether it is beautiful.
- What is received, fixed or only possible is decided only in `outlook` (`packages/contracts/src/outlook.ts`), without VAT and with nothing counted twice. So is every amount in a list, a board or a sum (`withoutTaxOf`, `use-worth.ts`): with VAT only on the page of an invoice, a proposal or a payment itself,
  and in what a customer has to pay. Nobody
  enters a bank balance. Whether money comes once or again and again is a field (`rhythm`), never another type. A forecast
  (`isForecast`) is an expense without a bill: the bill is a record of its own that points to it with `recurringId`, and takes its place.
- What money is sorted by is a `category`, a record people make and change: never a fixed list, and nothing may ask for one by its name. What a workspace starts with is in `defaultCategories`
  (`packages/contracts/src/categories.ts`), with fixed ids and English names that `titleOf` translates until somebody renames them. Income and expenses have their own (`checkCategory`). Whether something is only passed on,
  such as VAT, is `isPassedOn`. What a record takes over, from the opportunity to the invoice, is decided only in `inheritedCategory`, and `null` means that there is none. A change there needs a test in `categories`.
- What the server fills in (`complete`) or keeps consistent (`tidy`) is in `apps/api/src/sync/completion.ts`. What
  a change means is in `combine` in the contracts, used by the server and the devices.
- Lists people put in order have a `position`: compare with `comparePositions`, never `localeCompare`, and get
  new ones from `positionAfter`.
- Documents are inside each other (`parentId`). Show them with `outlineOf`, never by following the links
  yourself: a device may see a loop until the server has decided.
- A subtask is a task with a `parentId`. There is one level, decided in `completion.ts`. It has no project of its own. Lists show it
  only where its main task is not in sight (`tasksToShow`). How far tasks are is always a `TaskBar` or a `TaskCount`.
- A task with a `rhythm` comes again when it is done: the server makes the next one in `sync/recurring.ts`, and never a second one. Changes
  there need a test in `recurring`. A `view` is an address with a name, for one person, and with the address of a document it is a star (`use-favorites.ts`): whatever a list can be set to belongs in its address.
- `delete` puts something in the trash, `erase` removes it for good. Both take the parts along.
- The database checks what the contracts promise. A new type, or a link to several types, needs a
  `check_types` trigger in its migration (see `0004`), a new type also a `_whole` trigger (see `0007`), and
  limits of texts, days and numbers need a `check` in the schema. It must never refuse what the contracts allow.
- Text fields use `line`, `shortText`, `longText` or `text(max)` in `entities.ts`, never a bare `z.string()`:
  they take out what Postgres cannot store. `closedAt` follows the status by itself, see `closing.ts`.
- Old versions in the history are never rewritten. `modernize` makes them fit when they are restored, and
  devices load everything anew by themselves when fields change (`dataShape`).
- Files are shown from the server. Only what was added on a device is kept there, until the server has it and knows the file (`forgetFiles` in `client.ts`).
  A `Blob` from IndexedDB is never stored again or shown as it is, only a copy of it: Safari breaks it (`readFile` in `packages/sync/src/store.ts`).
- Presence belongs to an entity and a field, and to a `place`: the part of the app somebody has open, such as
  `finances`, which names no record. It looks the same everywhere: `Here`, a small circle with the face or icon and a ring in
  the colour of the person, orange for every agent. A face without a ring means whose something is. Only a cursor in a text has a
  name on it. Use `Visitors` at a record, `Mark` around an input, `Live` around a value and `Circles` for a place. Every input goes
  through `useField`.
- Whatever is about something else without belonging to it is connected by a `reference`, which has no direction: use
  `useLinks`. Another record is always shown as a `RecordBadge` or a `Chip` with its `RecordIcon`.
- Show values in overviews with `Value`, and records in tables with `RecordTable`. There, only a status or a stage can be changed. Filters belong in the address.
- In `apps/web`, logic is in `hooks/use-*.ts`, looks are in `components`, and what needs no React state is in `lib`, so
  that pages can be put together anew. Import from the same folder with `./`, from others with `@/`. In anything shown many times, use `useEntity`, `useList` and `usePresence`, not `useSync`.
- One entry in the history is one stretch of work, see `joins` in `apps/api/src/sync/history.ts`.
- Files are entities. Their content is in S3, named by its SHA-256 hash, and never changes. What the server
  finds out about it (`blob`, `passage`, `agent_request`) is not an edit: save it, then call
  `SyncService.refresh`.
- Long Markdown is read only through `MarkdownService`, never with `fromMarkdown`: some texts take minutes.
- Anything slow or risky runs in a process of its own (`background/helper.ts`), and everything pending is
  read from the database (`background/loop.ts`), so that a restart loses nothing.
- Everything has to work without an AI service. Claude acts only when a person calls it by its name
  or assigns it a task (`agents/note-request.ts`), never because of another agent. The one exception is an automation, and it follows only the Claude of the same person.
  Nobody can call or assign a task to the Claude of somebody else (`canAssignTo`). Called in a message, it is handed only that one and the one it answers (`takeRequests`),
  and replies in the conversation: the others there have not called it.
- An `automation` is an instruction for Claude, and each `run` of it one request to the Claude of whoever started it. Who may change or start what is decided only in
  `apps/api/src/sync/automations.ts`: only its owner changes one, and only people start runs or let one start by itself. What is due follows from the database, in
  `apps/api/src/automations/automations.service.ts`, with an id made from its reason, so that nothing happens twice. Which ones are offered where is decided in `automationsFor`
  (`packages/contracts/src/automations.ts`), and what Claude gets in `run-details.service.ts`. The app never offers ready-made ones: people write their own. A change there needs a test in `automations`.
  An automation is for any `recordType`, never for one in particular: no page has a button of its own. `RecordAutomations` shows them below every title.
  What somebody makes or moves on is noted in the same transaction (`noteCues`) and starts a moment later (`dueByCue`). Only the deeds of the owner and of their Claude count, never imports, question tasks or
  what somebody else does. What led to a run is in `automation_start.causes`: no automation twice in a chain, and at most `MAX_CHAIN`. The runs of one person go one after the other (`isTurn`), or nobody would know what led to what.
  `test/hundred.ts` has a hundred of them, and `hundred.test.ts` checks that exactly the right ones start: a new occasion needs some there.
  Whether Claude asks first is up to the instructions and to Claude, for each run (`howToAnswer`): never make it a setting. What Claude needs from its person is a task (`ask` in `run-details.service.ts`), never a question of another kind.
  Once it is done, the run goes on (`followQuestion`), and only its person can finish it (`checkQuestion`) and nobody else can write into it (`checkWords`), or somebody else could tell their Claude what to do.
  Whoever has started a run can stop it (`cancel` in `agents.service.ts`): its session cannot be ended from here, so every tool says so (`stoppedLately`), and its answer is refused. Started once more, Claude is told that it is on purpose (`ONCE_MORE`).
  What Claude is told each time, such as to send nothing outside, is `ALWAYS` in `run-details.service.ts`.
- The website shows real components of `apps/web`, never copies, and the whole app at `/demo/`. They talk to `DemoServer` in
  `apps/website/src/demo`, with invented data only. Its headline font is for the website and the start
  page of the docs, not for the app.
  Only what the system shows (island, widget, lock screen) is drawn anew, in `components/native`: keep it like the app.
  Pictures of the app are taken in the real app at GitHub (`pictures.yml`, `scripts/shots.json`), never with a drawn frame of a window or drawn tabs, and fetched with
  `scripts/shots.mjs`. Take them again when the app looks different. The logo that fills up on the start page is the one of the app (`filled` in `liquid.ts`). The faces are CC0, see `src/demo/people`.
- The start page tells one job of the demo in pictures, and Robin and Claude fly from one to the next (`components/story`). Who does what where, in points of a picture, is
  only in `src/content/story.ts`: look at all of it again when the pictures are new. They give each other a high five where a scene has `meets`: rarely, or it is nothing special. Without a script or with less motion, everything is there and stands still.
  Nothing in `flight.ts` follows what is scrolling at the same time, or it trembles: in a text above or below, the face of that text flies itself. What unite can do is on the
  pages of the features, not on the start page, which has few words and speaks of Robin in the third person.
- What the website says about features is in `src/content/features.ts`, and about other tools in `src/content/compare.ts`: only what their own
  documentation says, with its source and the day in `CHECKED`. Not found is not the same as missing. Every link goes through `to()`: the website may
  not be at the top of its address.
- A change that people, agents or hosts notice also changes `apps/docs`, which is for them alone. How to work on unite is in `docs/development`. Its links start with `/docs/`. The fields of
  records come from the contracts by themselves.
- What belongs on which page is in `docs/planning/04-oberflaeche.md`. Every page is a `Page`, every place is in
  `navigation.ts`, and what a list shows is in `lists.ts`. A record has one page (`pages/record.tsx`), whatever its
  type. New records are made with `CreateDialog`, empty places use `Nothing`, and links that look like buttons
  use `LinkButton`. Files in `components/ui` come from shadcn and stay as they are.
- Every text people read goes through `t()` or `n()` from `lib/i18n.ts`, in English, with its German in
  `lib/german.ts`. The colour and the icon of a status are decided only in `lib/choices.ts`.
- On a phone there are tabs instead of the sidebar: which ones, and what is behind "Content", is decided only in `navigation.ts`. A tab also needs its two icons in `Assets.xcassets`. The page
  shows them (`TabBar`), and in the app for iOS the system does, told by `useTabs`. What is on top of a page has to be a dialog, a menu
  or have `data-over-tabs`, or the tabs of the system stay in front of it.
- A page goes from edge to edge: use `var(--top)` and `var(--bottom)`, never `env(safe-area-inset-…)`, and `glass` for what floats.
- Links to pages are ordinary `<a href="/tasks">`. In code, use `navigate` from `lib/route.ts`, never `location` or `history`:
  the website shows the same components under an address of its own.
- Whatever shows a record has `data-record={id}`, which gives it the menu of a right click and of a finger that rests. All of a row or card opens it: where not
  all of it can be a link, spread `opensLink` (`lib/click.ts`), never links inside of links.
- User interface: shadcn with Base UI, preset `bbVJxYW`. Add components with
  `pnpm dlx shadcn@latest add <name>` in `apps/web`, and use theme colours, not fixed ones.
  Its skill is in `.claude/skills/shadcn`. Stay close to its official blocks.
- Whatever people move by hand goes through `useBoard`, `SortableRows`, or, onto another day, `DayPlanner`, so that mouse, touch and keyboard work alike.
  Light and dark are decided in `public/theme.js` and changed only through `theme.ts`.
- `apps/apple` is a shell: it shows the page of the server and has no logic of the workspace. Without a connection it shows `offline.html`, the same page in one file
  (`vite.offline.config.ts`), which it keeps for each account (`OfflinePage.swift`): what the client loads later has to work in there as well. Each account has a
  `WKWebsiteDataStore` of its own. Which address stays in the app is decided only in `Route.swift`, and what a
  link from outside may open only in `DeepLink.swift`: pages, never `/api`. The overview of
  accounts is native (on iOS a sheet, on a Mac a window) and apart from the page, which only asks for it (`lib/app.ts`) and never learns which others there are.
  On iOS, a page that is not shown stays in the window behind everything else (`keepAwake`), or the system puts it to sleep
  and its account hears nothing.
  On a Mac the page goes up to the top of the window: `data-titlebar` in `index.css` makes room for its buttons. After a change, look at the pictures of all three devices. Texts go into
  `Localizable.xcstrings`, with their German.
- Meetings are recorded and understood only on the device, in `apps/apple/Listening`: what needs neither a microphone nor a model is in `Hearing` and has a test there, the rest is in
  `Ears`. The sound never leaves the device, not even to the server, and neither it nor a voice is ever logged. The sound goes as soon as the text is there, both go with the account (`Studio.forget`).
  The page writes the transcript (`use-recording.ts`). A voice belongs to a person only because somebody said so. A change to models or thresholds needs a look at the numbers in `EarsTests`.
  A meeting has one transcript, and every later part goes on in it (`openTranscript`). A recording from the lock screen has no meeting until a page is open: then `meetingId` is empty.
  What is said meanwhile (`Live.swift`) is a preview on the device that records: never stored, sent or taken for the transcript. A recording added as a file (`Incoming.swift`) goes the same way as any other.
  Voices that belong to a member or a contact are shared by everybody (`SharedVoices.swift`, `shared-voices.ts`, `apps/api/src/voices`): on the server only through `encryption.ts`, never for agents, never
  in the feed or the history. A change there needs a test in `SharedVoicesTests` and `voices`. A transcript knows voices (`speaker`), people see persons (`speakers.ts`): who has which is changed only in `use-speakers.ts`, so that what the app has learned goes along. Whoever is refused is never learned, and nobody is recognized in a meeting that is `quiet`.
  Dictating starts with the globe key (`Globe.swift`), seen without any permission: the app looks at whether it is down (`GlobeKey`), and is never told of keys. On macOS 26, that stops what is typed into unite.
  FluidVoice is GPL: never look at its code. What the notch of a Mac shows is decided only in `Island.swift`, and how that looks in `IslandView.swift`: look at `50-island.png` after a change.
- Files from other apps come in through `Files.swift`, whatever the way: the icon in the Dock, the share menu of iOS (`CFBundleDocumentTypes`), or on a Mac the extension in `Share`, which only
  gives them to the app and never sends or stores anything itself.
- Providers refuse to be shown in an app, so that part happens in the browser of the system. The app needs no client of
  its own: `isFromApp` in `sign-in.service.ts` marks the way, and the cookie with the verifier never leaves the app.
- The tests of the whole app (`apps/apple/UITests`) are short, and each stands on its own: it starts with `begin()` and makes what it needs. `EssentialTests` is all that every push has to pass
  (`apps.yml`, the badge), everything else is in `FlowTests` (`apps-full.yml`). Whatever fails is tried once more by `test.sh`, which says so: a test that often needs that is broken.
- The app asks a server with `answer(to:)` in `ServerAddress.swift`, never with `URLSession.data(for:)`: once in a while that ends the whole app.
- How everything people see has to look and behave is in `DESIGN.md`, below. It holds for every new screen and every change to one. A decision about
  the design is written there in the same commit.
- ⌘Z is in `packages/sync/src/undo.ts` and takes back every change made through the client by itself. What people should not get back that way
  is excluded there. Where something disappears from sight, also call `offerUndo`.
- What the menus, shortcuts and Siri can do in the app is a `Command` in `Commands.swift` and an `AppCommand` in `lib/app.ts`: the page does it. A button in a
  notification calls `api/inbox`.
- MIT license: do not copy code from GPL or AGPL projects, and do not use BlockNote's `xl-*` packages.
- Entities and their fields are fixed on purpose. Do not add custom fields.
- No TanStack libraries.
- Versions used by several packages go into the `catalog` in `pnpm-workspace.yaml`.

## Design

@DESIGN.md

## Version constraints

- TypeScript stays on 6 until `@nestjs/swagger` and the Nest CLI support 7.
- pnpm stays on 11: when an older pnpm switches itself to 12, Turborepo cannot start it.
- Releases younger than one day are rejected (`minimumReleaseAge`). Pick an older version instead of
  adding an exception.

## Public repository

Never commit customer names, internal notes or real business data, including in fixtures.
