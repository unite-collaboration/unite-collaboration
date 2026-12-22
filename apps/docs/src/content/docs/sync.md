---

title: How sync works
description: What happens to changes offline, in conflicts and when something fails.
---

Every browser holds a full copy of the workspace and works on that copy. A change is first stored on
the device, then sent.

## Offline

You can read and change everything without a connection. Changes wait in a queue that survives closing
the browser. The header shows how many are waiting. Clearing the browser's site data deletes them.

## Conflicts

Changes are merged per field. If Anna changes the title and Ben the status, both stay. If both change
the title, the one that reaches the server last wins, and the other remains in the history.

A change to something that was deleted meanwhile is refused. unite shows it with the reason and its
content until you dismiss it, so that no work disappears silently.

## Guarantees

- **Once:** every change has an ID. If the answer is lost and the device sends it again, the server
  does not apply it twice.
- **In order:** the server numbers changes in the order they are committed, so a device that knows
  number 100 has seen everything before it.
- **Complete history:** a change and its history entry are saved together or not at all.
