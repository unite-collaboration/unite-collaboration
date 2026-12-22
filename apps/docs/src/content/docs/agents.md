---

title: Connect an agent
description: Let an agent work in unite through MCP.
---

An agent is a member of the workspace with a name and a token of its own. People see where it is and
which field it is editing, and its changes appear in the history under its name.

Create it on the server:

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js add-agent "Claude"
```

Then connect any MCP client that supports Streamable HTTP. For Claude Code:

```bash
claude mcp add --transport http unite https://unite.example.org/api/mcp \
  --header "Authorization: Bearer <token>"
```

To let people call their own Claude with @claude, see [Bring your own Claude](/claude/) instead.

## What an agent can do

| Tools                            | Purpose                                                   |
| -------------------------------- | --------------------------------------------------------- |
| `search`                         | Search everything, including documents and files          |
| `find`, `get`                    | List and read records of any type                         |
| `read_file`                      | Read the text of a file, and see a picture of it          |
| `outline`                        | See all documents in their order, and what is inside what |
| `edit_text`                      | Write in a document, meeting or proposal, block by block  |
| `create_…`, `update_…`           | Change records and comments, also on a single paragraph   |
| `create_many`                    | Bring in up to 50 records at once, with their text        |
| `move`                           | Change the order of tasks, documents and line items       |
| `delete`, `restore`, `erase`     | Use the trash                                             |
| `history`, `compare`, `restore`  | See who changed what, and bring a version back            |
| `forecast`                       | See the bank balance of the coming weeks                  |
| `inbox`, `clear_from_inbox`      | Read and clear what is new for the agent or its person    |
| `who_is_here`                    | See what others are looking at or editing                 |
| `focus`                          | Show others where the agent is about to work              |
| `get_requests`, `answer_request` | Work on comments with @claude and on assigned tasks       |

Reading and changing something moves the agent's focus there automatically. An agent that has been
quiet for two minutes no longer counts as present.

An agent that belongs to a person sees the private conversations of that person. Any other agent sees only
those it was added to.

## Bring in what you have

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

## Writing in documents

People see the agent's cursor and watch its text appear one block at a time. They can keep typing
meanwhile, even in the same paragraph.

`get` returns a document as blocks, each with an ID, a revision and its text as Markdown. To replace or
delete a block, the agent has to send the revision it has read. If someone changed that block since,
nothing is written and the agent is asked to read again.
