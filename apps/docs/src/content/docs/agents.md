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

## What an agent can do

| Tools                                | Purpose                                      |
| ------------------------------------ | -------------------------------------------- |
| `find_tasks`, `find_projects`, `get` | Read                                         |
| `create_…`, `update_…`, `delete`     | Change tasks, projects and comments          |
| `history`, `restore`                 | See earlier versions and bring one back      |
| `who_is_here`                        | See what others are looking at or editing    |
| `focus`                              | Show others where the agent is about to work |

Reading and changing something moves the agent's focus there automatically. An agent that has been
quiet for two minutes no longer counts as present.
