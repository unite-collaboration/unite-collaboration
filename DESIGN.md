# Design

How unite looks and behaves, for every new screen and every change to one. One design for all devices, in the style of shadcn and
within Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines). What belongs on
which page, and why, is in `docs/planning/04-oberflaeche.md`.

If shadcn and the guidelines contradict each other, first look for a small change to the whole design that suits both. Is there none, ask. Never
make something look different only on iOS.

## Before you build

1. Look for the same thing elsewhere in unite and use it. The parts are listed below.
2. Is there none, take the component or block of shadcn (Base UI, preset `bbVJxYW`). Files in `components/ui` stay as they come: a rule for all of
   them goes into `index.css`, by `data-slot`.
3. Only then write something of your own, in theme colours and with the parts of shadcn.

## Three widths

| Width             | Where                | What it has                                                                             | Decided by          |
| ----------------- | -------------------- | --------------------------------------------------------------------------------------- | ------------------- |
| below 48rem       | phone                | Four tabs at the bottom, no sidebar. Panels come from below                             | `useIsPhone`, `md`  |
| 48rem up to 64rem | tablet, held upright | The sidebar lies over the page, and goes away after a choice                            | `useIsMobile`, `lg` |
| from 64rem        | tablet across, Mac   | The sidebar stands beside the page and folds to icons. Details of a record on the right | `lg`                |

- A tablet is used mostly across. Design for that first, then for upright.
- What depends on the finger asks for `pointer: coarse` or `hasFinger`, never for the width: a tablet is wide and has fingers.
- Tabs are _Profile_, _Today_, _Messages_ and _Content_, then the search. _Profile_ is the face. They are icons without names. The name appears above a tab
  as long as a finger is on it, also while it slides along, and screen readers always read it. The one that is open is filled, and the face looks the same open or not: only what is behind it marks it, never a ring. In the app for iOS, the system shows the search as
  a button apart from the others, elsewhere it is in the same bar. It opens over the page. No other tabs: new places go into
  `navigation.ts` and appear in the sidebar and under _Content_. Tabs stay on a record, and are gone only in a conversation.

## The frame of a page

- Every page is a `Page`: title, way back, `actions` at the top right with the most important one last. On a phone, only the most important action
  has a word, everything else is behind the three dots.
- The title of a tab is large and shrinks when somebody scrolls. The title of a record moves up into the header.
- Pages go from edge to edge. Keep clear of the system with `var(--top)` and `var(--bottom)`. Content runs out below the header, without a line:
  on a phone it is blurred more and more and fades out, as the soft edge of iOS, and only while something is below the header.
- On a phone, a small line above the title of a record says what it is and leads to its list: _Tasks_, or _Documents › Handbook_ for what is inside
  of something else. Elsewhere the header says it.
- `glass` is for what floats above the page (tabs, round buttons in the header of a phone), never for content, cards or the sidebar.
- Back leads to where somebody came from, with filters and place as they were. The address knows filters, view and open tab.

## Which part for what

| For                                    | Use                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A task of its own over the page        | `Panel`: from the right, on a phone from below. Never `Sheet` or `Drawer` directly                                                                                                                                                                                                                                                                                                        |
| A new record                           | `CreateDialog`. Only the title is needed. It asks before it throws away what was written                                                                                                                                                                                                                                                                                                  |
| A short question                       | `AlertDialog`, only for what cannot be taken back. The button names the deed: _Delete account_                                                                                                                                                                                                                                                                                            |
| Views and filters above a list         | `Toolbar`, `Views`, and `FilterField` in a `FilterMenu`: one button on a phone                                                                                                                                                                                                                                                                                                            |
| What may be too wide for one line      | `Sideways`, around a `TabsList` or the attendees of a meeting: moves sideways, never up or down. What adds one stays beside                                                                                                                                                                                                                                                               |
| A list with its filters, to keep       | `SavedViews`: comes with every `FilterMenu`                                                                                                                                                                                                                                                                                                                                               |
| A table                                | `RecordTable` or `TableFrame`. On a phone it becomes a list, without a head                                                                                                                                                                                                                                                                                                               |
| Documents inside each other            | `DocumentTable` with a `DocumentList`: a button to unfold, `DocumentIcon` and the title, the same on every device                                                                                                                                                                                                                                                                         |
| Projects, goals                        | `RecordCards`, with how far each one is. Planned and active projects, the others are one click away                                                                                                                                                                                                                                                                                       |
| A board                                | `useBoard`, with `+` in the head of each column. A task is written right there, a deal or a proposal opens the form                                                                                                                                                                                                                                                                       |
| Invoices, income and expenses          | `MoneyList`, by when it is due. How sure money is: full, half, `striped`, see `certaintyFills`, for expenses `expenseFills`                                                                                                                                                                                                                                                               |
| How money is spread over categories    | `CategoryShare`: a bar for each, in its own colour, the most first. What is not certain is `striped`. A click narrows the page down to it, and the others stay in sight                                                                                                                                                                                                                   |
| A category                             | `CategoryName`: a dot in its colour, always with its name. New ones are typed right into the field: what matches nothing shows all there are first, and Enter alone never makes one. Everything else is in the settings (`CategorySettings`)                                                                                                                                              |
| An overview by topic                   | `Topic`, `TopicPart`                                                                                                                                                                                                                                                                                                                                                                      |
| A list of places or settings           | `MenuList`, `MenuEntry`                                                                                                                                                                                                                                                                                                                                                                   |
| One more task, below others            | `AddTask`: the outline of the row it will become                                                                                                                                                                                                                                                                                                                                          |
| Another record                         | `RecordBadge` or `Chip`, with the icon of its list in the colour of its status                                                                                                                                                                                                                                                                                                            |
| A proposal or an invoice as PDF        | `PdfButton`: the pages in a panel, the choice of their layout, and a button to save the file                                                                                                                                                                                                                                                                                              |
| Pages of a PDF                         | `PageStack`: pictures below each other. While something is drawn anew, the old ones stay in sight                                                                                                                                                                                                                                                                                         |
| An asset or a template in a list       | `AssetCard`: its first page, whole, on a quiet ground                                                                                                                                                                                                                                                                                                                                     |
| What a template takes                  | `ConfigForm`, made from its schema: a list folds its items and shows the page of the open one. What does not fit is said at its field, in red, with how much is too much                                                                                                                                                                                                                  |
| What has been made from a record       | The tab _Assets_ beside it (`RecordAssets`), always there, also when it is empty: any number, and _New asset_. Nothing about them in the header or above the text                                                                                                                                                                                                                         |
| Something from another website         | `outside-media.tsx`: says from where, and loads only with _Show_                                                                                                                                                                                                                                                                                                                          |
| Nothing there yet                      | `Nothing`: what will be here, and a button to make the first                                                                                                                                                                                                                                                                                                                              |
| Something was done and is out of sight | `offerUndo`                                                                                                                                                                                                                                                                                                                                                                               |
| A finger that pulls a row              | `useSwipe` with `SwipeHint`                                                                                                                                                                                                                                                                                                                                                               |
| Following somebody                     | `Here` with `canFollow`, in the header and the sidebar. `Following` says so at the lower end, with a frame in their colour                                                                                                                                                                                                                                                                |
| Something is being recorded            | In the meeting `MeetingRecorder`, elsewhere `RecordingPill`. Blue while it runs, amber while it is paused, never red. Outside of unite, see the next line                                                                                                                                                                                                                                 |
| What is being said                     | `LiveTranscript` under _Transcript_, and its last words as `LiveCaption` below the recording on the other tabs. What may still change is grey. It follows the end until somebody scrolls up                                                                                                                                                                                               |
| A recording outside of unite           | On a Mac `IslandView`: black around the camera, elsewhere a capsule of glass in the menu bar. The wave runs from the middle to both sides, and its light gets brighter with the voice. Its wave, its microphone and its lower edge have the colours of the logo, from violet to green, and on the lock screen as well: outside of unite, they say who listens. Paused, all of it is amber |
| How well a voice is known              | A bar with words next to it, never a percentage: it says how much there is to compare with, not how often it is right                                                                                                                                                                                                                                                                     |
| Who speaks in a transcript             | `SpeakerButton` for each person, once, however many voices they have, in one line that moves sideways. Whoever has no name comes first. The name above a line (`LineSpeaker`) opens the same                                                                                                                                                                                              |
| What Claude can do with a record       | `RecordAutomations` below the title of every record: a button with the title of each automation that fits, in one line that moves sideways. Never a button with a name of its own on one kind of page                                                                                                                                                                                     |
| What Claude does by an automation      | `RunCard`, on the page of the automation and of what it was about. There it names the automation, and what is finished takes one line that unfolds. Whatever Claude needs from somebody is a task of theirs, never a question of another kind: it is in the card to tick off, and with all their other tasks                                                                              |
| What Claude would do                   | A list with ticks in the text of its task. A tick is a yes there: it stays readable, and what somebody has unticked is struck out                                                                                                                                                                                                                                                         |
| A file nobody has said a place for     | `FileInbox`: the whole page takes it, and a note says what becomes of it. Whatever takes files by itself goes first                                                                                                                                                                                                                                                                       |
| How much is new                        | `NewCount`, always in the red of `--news`                                                                                                                                                                                                                                                                                                                                                 |

## Sizes and text

- A finger hits at least 44 × 44 px. `index.css` enlarges buttons, triggers and checkboxes around what people see. Anything you build without them needs
  at least 44 px itself, or an entry there. With a mouse, unite stays dense.
- Sizes are in `rem`, never in `px`: text follows the size somebody has set on the device. No text below 11 px.
- Tabs have to fit on a phone of 375 px in German without scrolling. Below 48rem their text is 0.8125rem.
- A task looks the same on a phone in every view, as on its card: the title in full, below it small what there is to say, and the face of
  whoever does it at the bottom right.
- People are called by their first name wherever their face is next to it, and an agent is _Anna's Claude_, or whatever Anna calls it. The whole name is only for two with the same first
  name, for a face alone when somebody points at it, and for accounts. `displayName` decides it.
- What the app says about an agent has its name in it, _Chatty is working on it_, or says _your agent_ where none is connected. _Claude_ is written only where the
  provider is meant. Here, _Claude_ stands for all of them.
- A list of conversations has one order, the latest first, people and groups alike. Its faces are large, and on a phone a line begins where the names do. A
  heading inside a list on a phone is as large as in the apps of the system, never small and grey.
- All tables have rows of the same height, as high as those of the contacts, whatever is in them.
- An outline has no lines and no frame, on every device: how far something is indented says enough. It shows no handle, no face and no date. The whole row moves it, and everything else is in its menu.
- An outline on a phone is folded at first. The title has the whole width and up to three lines. What unfolds it is a button in front, as high as the row, so that a finger does
  not open the document instead. Everything else is in the menu of the row.
- A picture always has a thin edge, drawn on top of it by `Thumbnail`: a white one would have no end otherwise.
- The emoji of a document takes the place of its icon in the outline and on small cards, and is never next to it.
- What is inside of a document is above its text, as in the outline. What it is inside of is only above its title, and _Move…_ in its menu changes it.
- Favorites and what was used last are in one row of equal cards above the outline: on a phone an icon and up to two lines, elsewhere with the
  beginning of the text. Where there is room, they are beside the outline on the right, two next to each other. A star says which ones are favorites.
- What is finished does not pile up: a board shows what was done in the last 14 days, and the number of the rest on a button.
- When it gets narrow or text gets large, break lines and put labels above their fields. Never cut off an amount, a title in its own header, or a button.
  Badges and table cells may be cut, because the whole is one click away.
- Inter for all text, Lucide for all icons, on every device, also in the native tabs (`Tab-…` in `Assets.xcassets`).

## Colour

- Only colours of the theme. Tones (`--tone-…`) belong to a status and come from `lib/choices.ts`: grey not started, blue running, amber waiting, green
  succeeded, red not. Orange is agents and nothing else, whoever makes them.
- Text has a contrast of at least 4.5 to 1, in light and dark. Colour never says something alone: there is an icon or a word with it.
- The colours of categories (`--category-…`) are chosen by people, and are for nothing else: never for a status, and none of them is the orange of agents. They have been checked for people who see colours
  differently. A chart shows at most seven of them, each colour once, and puts the rest into grey.
- One filled button per view, for the most important action. Red only for what deletes.
- Light and dark come from the device, unless somebody has chosen in the settings. More contrast and less transparency are handled in `index.css`.

## Movement

All of it is in `motion.css`. It is subtle and answers somebody:

- Coming back with a swipe shows the page as it was, at once: the finger has already moved it there. Only what opens has a movement.
- What opens comes from where it was opened, and takes at most a quarter of a second. Something bouncy uses `--spring`.
- Cards that open have `lifts`: up by one pixel under the mouse, and in a little when pressed. Buttons and tabs give way when pressed.
- A tick springs, a group unfolds, a new number grows into place. Nothing moves by itself, loops or delays what somebody wants to do.
- Only `opacity`, `translate` and `scale`, except for what unfolds. Everything stands below `prefers-reduced-motion: no-preference`.

## What people can rely on

- **Every deed has more than one way.** A swipe, a shortcut or a right click is never the only one. A finger that rests does what a right click does:
  give everything that shows a record `data-record`.
- **Whatever opens can be closed.** A row never turns into a form: what does not fit into it is in a `Panel`, see `LineItemPanel`.
- **Undo instead of asking.** ⌘Z takes back every change to a record. Only what is gone for good asks first.
- **One tap opens.** A record named in a text opens with the first tap of a finger, never only after the text has the cursor (`opensRecordsAtOnce`).
- **Moving by hand** works with mouse, finger and keyboard.
- **The search is ready to type in** as soon as it opens, on a phone with its keyboard. At the end of its field, two quiet buttons narrow it down to one kind and close it. Before somebody types, it offers what can be made and where to go. If nothing contains the
  words, it says so first. What is only similar comes below.
- **Only the page scrolls.** With a mouse or a trackpad it stops at its ends, so that the header and the sidebar never move.
- **Nothing zooms by itself.** With a finger, no text somebody writes is smaller than 16 px, or iOS enlarges the whole page.
- **The keyboard moves nothing.** A window stays where it is, makes room at its lower end and scrolls only as far as it takes to see the cursor, which is where
  the finger was. `lib/keyboard.ts` does that for every window, so nothing else may measure the keyboard or scroll to a field.
- **The right keyboard** for each field: numbers, addresses, mail, and a fitting return key.
- **With a finger, texts say what a finger does:** _Choose files_ instead of _Drag files here_, see `hasFinger`.
- **Without colour, mouse or sight:** every icon button has an `aria-label`, focus is visible, headings and lists are real ones.
- **Whoever is recorded can see it.** As long as unite listens, it says so: in the meeting, on every other page, and outside of the app around the camera of a Mac, in the Dynamic Island and
  on the lock screen. From everywhere it can be paused and ended. The waves there move only with the voice.
- **On a Mac**, what is done often is in the menus as well, see `Commands.swift`. Do not reuse a shortcut of the system.
- **Words:** short, and no prose. An empty place says in a few words what belongs there, a hint is one short sentence at most, and nobody is told what a button
  next to it says already. Only what cannot be taken back, costs something or is about privacy says a bit more. A field, a trigger and a state have the exact name people know from other tools: _Trigger_, _Schedule_, _Status changed_, never _When it is new_. In sentence case, and the same for the same thing everywhere. English through `t()`, German in `lib/german.ts`, with _du_.

## Decided, do not change without asking

Assets, templates and design systems are one place with three tabs, the assets first. No editor for templates and design systems, and no exchange of the design system. Whoever makes something begins at the record. Never make a text smaller so that it fits.
No ready-made templates or design systems: everybody starts without any. No logo and no colour in the settings: both come from the design system. No ready-made automations to choose from, neither on their page nor in their form. Inter and Lucide instead of the fonts and icons of the system. A setting for light and dark. An opaque sidebar with a fixed width. No tabs on tablets.
No names below the icons in the tabs, as in Safari: labels were tried and rejected. No "More": it is called _Content_. No projects or documents inside the sidebar. In the sidebar, only
content has names: _Today_, _Inbox_, _Messages_ and the search are four icons side by side above it, on the left, on a Mac in one line with the buttons of the window. They never move, and a line that does not reach the edges is below them. Folded, the sidebar on a Mac stays as wide as these buttons. _Settings_ and _Trash_ are in the menu of the person below, and on a phone on their _Profile_. Its icons are larger when it is folded.
New records in a panel, never in a small window. There, the text has all the room there is, and the files are at the lower end.

## Before you are done

Look at it in the running app, with invented data, in light and dark:

| Device          | Size       |
| --------------- | ---------- |
| Small phone     | 320 × 693  |
| Phone           | 402 × 874  |
| Phone, across   | 874 × 402  |
| Tablet, upright | 834 × 1210 |
| Tablet, across  | 1210 × 834 |
| Mac             | 1280 × 820 |

`pnpm --filter @unite/website looks` takes these pictures by itself, and fails if a page scrolls sideways.

- Nothing scrolls sideways except boards and tables, and nothing is hidden behind the tabs, the header or the keyboard.
- Once with large text: set `--system-text` on `<html>` to `30px`, on a device with a finger.
- Once with the keyboard only, and once with less motion.
- With a change to `apps/apple`, look at the pictures of all three devices, see `apps/apple/scripts/results.sh`.
