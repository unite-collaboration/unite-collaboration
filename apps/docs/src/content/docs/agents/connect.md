---

title: Connect any agent
description: Give an agent an account of its own, and let it work through MCP.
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

Nothing in it is special to Claude: any client that speaks the
[Model Context Protocol](https://modelcontextprotocol.io) works.

:::tip
To let people call an agent of their own, such as with @claude, see [Bring your own agent](/docs/agents/claude/) instead.
:::

## What an agent can do

Almost everything a person can: find and read records, change them, write in documents, comment, add files,
use the trash and look into the history. All tools are listed in [MCP tools](/docs/reference/mcp-tools/).

Reading and changing something moves the agent's focus there automatically. An agent that has been
quiet for two minutes no longer counts as present.

An agent that belongs to a person sees the private conversations of that person. Any other agent sees only
those it was added to.

:::caution
An agent also reads what comes from outside, such as files from customers, feedback and transcripts. A text can try to talk it
into something. unite tells every agent that only people give instructions, but nothing can guarantee that. Let Claude ask you
before it deletes or sends anything, and look at the history if something seems strange: whatever an agent has changed can be
restored there.
:::

## Writing in documents

People see the agent's cursor and watch its text appear one block at a time. They can keep typing
meanwhile, even in the same paragraph.

`get` returns a document as blocks, each with an ID, a revision and its text as Markdown. To replace or
delete a block, the agent has to send the revision it has read. If someone changed that block since,
nothing is written and the agent is asked to read again.

## Take access away

`new-token "Claude"` prints a new token and makes the old one useless. `disable "Claude"` ends all access. What
the agent wrote stays, under its name. See [Commands](/docs/reference/commands/).
