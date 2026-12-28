# How sync works

The queue, the feed, and why nothing gets lost.

Every browser holds a full copy of the workspace and works on that copy. A change is first stored on the
device, then sent. What that is like for people is in [Working offline](../../apps/docs/src/content/docs/using/offline.md). This page is about
how it is done.

## The way of a change

```text
 device                                server
┌─────────────────────┐   push   ┌──────────────────────────┐
│ copy ← queue        │ ───────► │ check, number, save      │
│   ▲                 │          │ (entity, history, feed)  │
│   │     pull        │ ◄─────── │                          │
│   └── cursor        │ "changed"│ live socket              │
└─────────────────────┘          └──────────────────────────┘
```

1. The app changes a record through `SyncClient`. The change gets an id, goes into the queue in IndexedDB, and
   is on the screen at once.
2. The queue is sent to `/api/sync/push`, up to 200 changes at a time. Each one is applied or refused on its
   own, so a bad one does not hold up what comes after it.
3. The server checks the change, gives it the next number in the feed, and saves it together with its entry in
   the history, in one transaction.
4. Everybody else hears "changed" on the live socket and asks `/api/sync/pull` for what comes after the last
   number they know. If the message gets lost, they ask every 30 seconds anyway.

The screen always shows the copy with the waiting changes on top.

## Fields and texts

**Fields** are merged one by one: the last change of a field wins. Changes of different fields of the same record
never get in each other's way.

**Texts** are [Yjs](https://yjs.dev) documents. They travel through the same queue and feed as `edit` changes,
which can be merged in any order with the same result. Every text starts from the same bytes (`EMPTY_BODY`), so
that two people who start writing at once write in the same document.

## Guarantees

- **Once:** every change has an ID. If the answer is lost and the device sends it again, the server
  does not apply it twice.
- **In order:** the server numbers changes in the order they are committed, so a device that knows
  number 100 has seen everything before it.
- **Together:** a change and its history entry are saved together or not at all.

One writer at a time holds a lock until it has committed. Without it, a device could ask for what comes after
100 while number 99 is still being saved, and would never hear of it.

## Who gets what

`visibility.ts` is the only place that decides who sees a record. A pull contains only that. Whoever leaves a
conversation is told what to remove, and whoever joins gets all of it, also what is old.

## When the server starts over

After [restoring a backup](../../apps/docs/src/content/docs/self-hosting/backup.md), numbers would be given twice. `after-restore` therefore
gives the feed a new name, its `epoch`. A device that comes with the old one is told to drop its copy and to start
from the beginning. It does the same when an update brings new fields. Changes that are waiting are kept
in both cases.

## How it is tested

`apps/api/test/sync.test.ts` lets several devices change things at random, lose their connection, send twice and
come back, and then compares them. More runs find more:

```bash
CHAOS_SEEDS=1,2,3 pnpm --filter @unite/api test
```
