---

title: Move in from another tool
description: Let an agent bring your tasks, documents and contacts to unite.
---

To move in from another tool, connect an agent to both and tell it what goes where. For more than a few records, it sends
[one file](#all-of-it-in-one-file). `create_many` takes up to
50 records per call, which can point to each other, so a whole tree of documents with its company and
project fits into one call. It answers for each record separately: whatever is refused comes with a reason,
and everything else is there.

## From Notion, for example

1. Connect [unite](/docs/agents/connect/) and Notion to the same Claude. For Notion, that is under _Connectors_ in the settings of Claude.
2. Tell it what you want: "Bring the projects and tasks from my Notion to unite. Show me first what goes where."
3. Look at a few records before you let it bring in the rest. All of one run can be [taken back](#repeat-it-safely).

The rest of this page is for the agent, and for everybody who wants to know exactly.

## All of it in one file

`create_upload` with `purpose: "import"` answers with an address that takes a file. It needs no token, works once, and only for a
quarter of an hour. Each line is one record, in the format of `create_many`:

```json
{"type":"transcript","data":{"meetingId":"$m-1","externalId":"m-1-said"},"utterances":[{"at":12,"speaker":"Anna","text":"Hello"}]}
{"type":"meeting","data":{"title":"Weekly","on":"2026-01-31","externalId":"m-1"},"result":"We take the blue one."}
```

```bash
curl --fail -X PUT --data-binary @import.jsonl "<address>" \
  -H "Content-Type: application/octet-stream"
```

- There can be as many lines as you like, up to 50 MB. A transcript has no limit of its own.
- `"$"` and an `externalId` works for the whole file, also for a record further down.
- What is there already with the same `externalId` is updated. In a transcript, only what is different changes.
- The answer says how many records were `created` and `updated`, and has a list of `errors`, each with its `line`. All other lines are
  there. Correct those, and send the file again to a new address.
- If it takes longer than 20 seconds, the answer is `{"state":"running"}`, and it goes on by itself. A `GET` to the same address says how far it is, and
  for an hour how it ended.
- Without an `importId`, the import gets one, which is in the answer.

The file itself is not kept.

## Repeat it safely

- Give every record an `externalId`: what it is called where it comes from. If `create_many` finds one that is known already, it
  leaves that record as it is, and says `skipped`. The same call twice is therefore the same as once. With `onConflict: "update"`, it
  replaces the fields and texts, and with `"error"`, it writes nothing at all. A file always updates.
- `"$"` and an `externalId` stands for the id of that record, also in later calls. `update_many` connects in a second pass what did not exist yet
  in the first.
- `sourceUrl` keeps the address of the original.
- Give all calls of one run the same `importId`. `remove_import` puts everything from that run into the trash, and touches nothing
  else.

## People who have not signed in yet

`create_member` adds somebody with a name and an email address. They can have tasks, attend meetings and be the author of something at once.
It sends no email and gives no access: that is decided by [`MEMBERS`](/docs/self-hosting/people/). When they sign in with this address for the
first time, all of it is theirs.

`createdById` says who wrote something, also a comment. For somebody else, it needs an `importId`, and the comment is marked as imported.

## Dates

Every record can keep its dates: give it `createdAt` and `updatedAt`, such as `2021-03-31` or
`2021-03-31T09:30:00Z`. The same works in every `create_…` and `update_…`, also to correct them later. A
record that comes with `createdAt`, `createdById` or `importId`, or is changed with `updatedAt`, puts nothing into anyone's inbox and calls no agent. What was done has its
last change as the day it was finished, unless you give `closedAt`. The history still says when something came to
unite.

## Files

`create_file` takes small files directly. For larger ones, up to 200 MB, `create_upload` answers with an address that needs no
token, works once, and only for a quarter of an hour:

```bash
curl --fail -X PUT --data-binary @offer.pdf "<address>" \
  -H "Content-Type: application/octet-stream"
```

With a token of your own, you can also send the content first, and then give `create_file` the hash:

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
4. If something went wrong, take it back with `remove_import` and start again.
