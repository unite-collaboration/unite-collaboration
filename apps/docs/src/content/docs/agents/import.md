---

title: Move in from another tool
description: Let an agent bring your tasks, documents and contacts to unite.
---

To move in from another tool, connect an agent to both and tell it what goes where. `create_many` takes up to
50 records per call, which can point to each other, so a whole tree of documents with its company and
project fits into one call. It answers for each record separately: whatever is refused comes with a reason,
and everything else is there.

Every record can keep its dates: give it `createdAt` and `updatedAt`, such as `2021-03-31` or
`2021-03-31T09:30:00Z`. The same works in every `create_…` and `update_…`, also to correct them later. A
record created with `createdAt` puts nothing into anyone's inbox and calls no agent. What was done has its
last change as the day it was finished, unless you give `closedAt`. The history still says when something came to
unite.

`create_file` takes small files directly. Send large ones, up to 200 MB, to the server first, and then give
`create_file` the hash:

```bash
hash=$(sha256sum offer.pdf | cut -d " " -f 1)
curl --fail -T offer.pdf "https://unite.example.org/api/blobs/$hash" \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/octet-stream"
```

Things that need nothing else are fine as they are: a contact without a company, a document without a
project, money that came in without a proposal.

## A way that works

1. Start with a copy to try things out, or with a small part.
2. Bring in companies and contacts first, then projects, then what belongs to them.
3. Let the agent compare the numbers in the end: how many there were, how many there are.
4. If something went wrong, let it put what it created into the trash. The history says what that was.
