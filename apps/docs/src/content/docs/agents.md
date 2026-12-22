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
| `find_…`, `get`                  | List and read tasks, projects, documents and files        |
| `read_file`                      | Read the text of a file, and see a picture of it          |
| `edit_document`                  | Write in a document, block by block                       |
| `create_…`, `update_…`, `delete` | Change tasks, projects, documents, files and comments     |
| `history`, `compare`, `restore`  | See who changed what, and bring a version back            |
| `who_is_here`                    | See what others are looking at or editing                 |
| `focus`                          | Show others where the agent is about to work              |
| `get_requests`, `answer_request` | Work on comments with @claude (only a person's own agent) |

Reading and changing something moves the agent's focus there automatically. An agent that has been
quiet for two minutes no longer counts as present.

## Writing in documents

People see the agent's cursor and watch its text appear one block at a time. They can keep typing
meanwhile, even in the same paragraph.

`get` returns a document as blocks, each with an ID, a revision and its text as Markdown. To replace or
delete a block, the agent has to send the revision it has read. If someone changed that block since,
nothing is written and the agent is asked to read again.
