---

title: How sync works
description: What happens to changes offline, in conflicts and when something fails.
---

Every browser holds a full copy of the workspace and works on that copy. A change is first stored on
the device, then sent.

## Offline

You can read and change everything without a connection. Changes wait in a queue that survives closing
the browser. The top of the page shows how many are waiting. Clearing the browser's site data deletes them, and
so does signing out, which asks first.

Files are uploaded on their own, after everything else, so a large one holds nothing up.

## Conflicts

Changes are merged per field. If Anna changes the title and Ben the status, both stay. If both change
the title, the one that reaches the server last wins, and the other remains in the history.

The text of a document is different: there, nobody overwrites anybody. Several people can type in the
same paragraph, online or offline, and everything they wrote is kept. Writing in a document that was
deleted meanwhile brings it back.

A field that is a choice of another record becomes empty if that record was deleted for good meanwhile.

Any other change to something that was deleted meanwhile is refused. unite shows it with the reason and its
content until you dismiss it, so that no work disappears silently.

A change the server cannot accept is shown the same way, and what comes after it is sent regardless.
Characters that cannot be stored, such as half an emoji, are taken out.

What you can no longer see, because you left a conversation, is removed from your devices at the next
connection. A message you wrote there offline after that is refused.

## Updates

After an update of unite, each device loads its copy anew. Until that is done, also without a
connection, it works with what it has, and changes that are waiting are kept.

## History

One entry covers everything that was changed in one go, also by several people at once. A new entry
starts after a break of ten minutes, and at the latest after an hour. Open an entry to see what was
added and removed, with a colour for each person, or to go back to it. That works for
entries from older versions of unite as well: fields that did not exist then stay as they are. Going back adds an entry of its
own, so it can be undone too.

Single key presses are not kept: you can go back to the end of each entry, not to a point in between.

## Guarantees

- **Once:** every change has an ID. If the answer is lost and the device sends it again, the server
  does not apply it twice.
- **In order:** the server numbers changes in the order they are committed, so a device that knows
  number 100 has seen everything before it.
- **Together:** a change and its history entry are saved together or not at all.
