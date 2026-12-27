---

title: Working offline
description: What you can do without a connection, and what happens when two people change the same thing.
---

Every browser holds a full copy of the workspace and works on that copy. A change is first stored on
the device, then sent.

## Without a connection

You can read and change everything without a connection. Changes wait in a queue that survives closing
the browser. The top of the page shows how many are waiting. Clearing the browser's site data deletes them, and
so does signing out, which asks first.

Files are uploaded on their own, after everything else, so a large one holds nothing up.

The [apps for Apple devices](/docs/using/apps/#without-a-connection) can do all of this, too.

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

:::note
Offline use needs HTTPS, or `localhost`. That is a rule of the browsers.
:::
