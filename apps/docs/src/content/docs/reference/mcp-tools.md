---

title: MCP tools
description: Every tool an agent has in unite.
---

The server speaks MCP over Streamable HTTP at `/api/mcp`, with a bearer token: that of the agent, or the one Claude
gets when a person [lets it in](/docs/agents/claude/). It keeps no sessions, so a restart disconnects nobody. How to connect is in [Connect any agent](/docs/agents/connect/).

What the fields of each type mean is in [Records](/docs/reference/records/). Agents get the same descriptions with
the tools.

## Read

| Tool        | Input                                                                                | What it does                                                                   |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `find`      | `type`, `text`, `status`, `linkedTo`, `responsibleId`, `dueUntil`, `offset`, `trash` | Lists records of one type, latest change first, 100 at a time. Filters combine |
| `get`       | `id`                                                                                 | One record with its comments, files, and its text as blocks                    |
| `search`    | `text`, `type`                                                                       | Searches everything, also inside documents and files                           |
| `outline`   | `id`                                                                                 | Documents in their order, indented by what they are inside of                  |
| `read_file` | `id`, `offset`                                                                       | The text in a file, and a picture of it. Long texts come in parts              |
| `forecast`  | `weeks`                                                                              | The bank balance week by week, in cents                                        |

## Write

| Tool            | Input                                                   | What it does                                                                       |
| --------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `create_<type>` | the fields, `markdown`                                  | Creates a record. Most types can come with their text                              |
| `update_<type>` | `id`, the fields                                        | Changes fields. Those left out stay as they are                                    |
| `create_many`   | `records`                                               | Up to 50 records of any type. They can point to each other with `ref` and `"$ref"` |
| `create_file`   | `name`, `mimeType`, and one of `text`, `base64`, `hash` | Adds a file                                                                        |
| `edit_text`     | `id`, `changes`                                         | Up to 50 changes to a text, in order                                               |
| `move`          | `type`, `id`, `afterId`                                 | Puts a task, document or line item after another one, or at the top with `null`    |

Both `create_…` and `update_…` take `createdAt` and `updatedAt` for what is older than its entry in unite.

The changes of `edit_text` are:

| `action`       | Needs                             |
| -------------- | --------------------------------- |
| `append`       | `markdown`                        |
| `insert_after` | `blockId`, `markdown`             |
| `replace`      | `blockId`, `revision`, `markdown` |
| `delete`       | `blockId`, `revision`             |

The `revision` comes from `get`. If somebody changed the block since, nothing is written, and the agent has to read again.

## History and trash

| Tool      | Input                   | What it does                                                       |
| --------- | ----------------------- | ------------------------------------------------------------------ |
| `history` | `id`                    | Who changed what and when, newest first                            |
| `compare` | `id`, `version`         | What a version changed, and who wrote it                           |
| `restore` | `type`, `id`, `version` | Goes back to a version, also of something deleted. Can be undone   |
| `delete`  | `type`, `id`            | Moves a record to the trash, with what belongs to it               |
| `erase`   | `type`, `id`            | Removes something in the trash for good. **This cannot be undone** |

## Work with others

| Tool               | Input                           | What it does                                                             |
| ------------------ | ------------------------------- | ------------------------------------------------------------------------ |
| `who_is_here`      | none                            | All members, and what those who are online are looking at                |
| `focus`            | `entityId`, `field`, `activity` | Shows others where the agent is. `get` and changes do that by themselves |
| `inbox`            | none                            | What is new for the agent, or for the person it works for                |
| `clear_from_inbox` | `id`                            | Marks something in the inbox as dealt with                               |

Two more are only for agents that [belong to a person](/docs/agents/claude/):

| Tool             | Input                 | What it does                                                                 |
| ---------------- | --------------------- | ---------------------------------------------------------------------------- |
| `get_requests`   | none                  | Takes over comments with @claude and assigned tasks. Each is handed out once |
| `answer_request` | `requestId`, `answer` | Finishes a request with an answer below the comment or on the task           |
