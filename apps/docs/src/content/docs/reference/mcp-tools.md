---

title: MCP tools
description: Every tool an agent has in unite.
---

The server speaks MCP over Streamable HTTP at `/api/mcp`, with a bearer token: that of the agent, or the one Claude
gets when a person [lets it in](/docs/agents/claude/). It keeps no sessions, so a restart disconnects nobody. How to connect is in [Connect any agent](/docs/agents/connect/).

What the fields of each type mean is in [Records](/docs/reference/records/). Agents get the same descriptions with
the tools.

## Read

| Tool        | Input                                                                                                          | What it does                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `find`      | `type`, `text`, `status`, `linkedTo`, `responsibleId`, `dueUntil`, `externalId`, `importId`, `offset`, `trash` | Lists records of one type, latest change first, 100 at a time. Filters combine                                         |
| `get`       | `id`, `outline`, `section`, `part`, `offset`                                                                   | One record with its comments, files, and its text as blocks. Long texts come in parts; `outline` has only the headings |
| `search`    | `text`, `type`                                                                                                 | Searches everything, also inside documents and files                                                                   |
| `outline`   | `id`                                                                                                           | Documents in their order, indented by what they are inside of                                                          |
| `read_file` | `id`, `offset`                                                                                                 | The text in a file, and a picture of it. Long texts come in parts                                                      |
| `finances`  | `from`, `months`                                                                                               | Income and expenses month by month, in cents and without VAT: what is done, fixed and possible                         |

## Write

| Tool              | Input                                                   | What it does                                                                                                        |
| ----------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `create_<type>`   | the fields, `markdown`                                  | Creates a record. Most types can come with their text                                                               |
| `update_<type>`   | `id`, the fields                                        | Changes fields. Those left out stay as they are                                                                     |
| `create_many`     | `records`, `onConflict`                                 | Up to 50 records of any type. They can point to each other with `ref` and `"$ref"`                                  |
| `update_many`     | `records`                                               | Changes up to 50 records, each by its `id` or `externalId`                                                          |
| `create_member`   | `email`, `name`                                         | Adds somebody who has not signed in yet. Gives no access                                                            |
| `remove_import`   | `importId`                                              | Puts everything that came in with one import into the trash                                                         |
| `create_file`     | `name`, `mimeType`, and one of `text`, `base64`, `hash` | Adds a file                                                                                                         |
| `create_download` | `ids` of files, invoices, proposals or assets           | Addresses to save originals from, without a token, for 15 minutes. Invoices, proposals and assets come as their PDF |
| `create_upload`   | `name`, `mimeType`, `targetId`, `purpose`               | An address to send one larger file to, without a token. Also a whole import                                         |
| `edit_text`       | `id`, `changes`, `updatedAt`                            | Up to 50 changes to a text, in order                                                                                |
| `move`            | `type`, `id`, `afterId`                                 | Puts a task, document or line item after another one, or at the top with `null`                                     |

Both `create_…` and `update_…` take `createdAt` and `updatedAt` for what is older than its entry in unite, and `externalId`
and `sourceUrl` for where it comes from. More about that is in [Move in from another tool](/docs/agents/import/).

Whatever writes answers briefly, with ids, versions and revisions, and does not repeat the text. `delete` only answers with the id.

The changes of `edit_text` are:

| `action`       | Needs                             |
| -------------- | --------------------------------- |
| `append`       | `markdown`                        |
| `insert_after` | `blockId`, `markdown`             |
| `replace`      | `blockId`, `revision`, `markdown` |
| `delete`       | `blockId`, `revision`             |

The `revision` comes from `get`. If somebody changed the block since, nothing is written, and the agent has to read again.

### Markdown

Texts are Markdown, with a few additions. What `get` answers can be written again as it is.

| What                | How                                                                         |
| ------------------- | --------------------------------------------------------------------------- |
| Mention of a record | `[Title](unite:task/<id>)`. Only the id counts: people see today's title    |
| Mention by its name | `[Title](unite:task/$<externalId>)`, for what came from elsewhere           |
| Mention of a member | `[Name](unite:member/<id>)`                                                 |
| Toggle              | `<details>` with a `<summary>`. As a heading: `<summary>## Title</summary>` |
| Callout             | `> [!NOTE] 💡 blue` and its text in the lines below, each with `>`          |

A member hears of a mention, unless it comes with an import. Mentioned records are connected by a `reference` of the kind `mentioned`,
which comes and goes with the text.

A meeting has three texts. `create_meeting` and `create_many` take `preparation`, `markdown` for the notes, and `result`, `append` in `edit_text` takes a
`part`, and `get` says of each block which `part` it is in.

## Meetings

| Tool                 | Input                                       | What it does                                                                  |
| -------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| `read_transcript`    | `meetingId`, `from`, `to`, `text`, `offset` | What was said: all of it in parts, a range in seconds, or only around a word  |
| `append_transcript`  | `meetingId`, `utterances`, `after`          | Adds up to 500 utterances at once. Also `externalId`, `sourceUrl`, `importId` |
| `correct_transcript` | `meetingId`, `utterances`, `speakers`       | Corrects single ones, or a speaker for everything they said. **Final**        |

`get` only says that there is a transcript, and never contains it.

Times are seconds since the beginning of the meeting. If there is a second recording, give `append_transcript` a `shift`: how many seconds after
the first one it began. Then `[1:11:23]` means only one place. `correct_transcript` takes a `shift` with `fromId` and `by` for one that is
there already.

Feedback has its place in `at`, and further ones in `alsoAt`. A `reference` between a meeting and anything else, such as an idea, can have one in `at`.

## Assets

| Tool                    | Input                                      | What it does                                                                                |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `get_template`          | `id`, `source`                             | What a template takes, as a JSON schema, with an example and the rules of its design system |
| `find_in_library`       |                                            | The templates that come with unite                                                          |
| `add_from_library`      | `key`                                      | Adds one of them                                                                            |
| `create_asset`          | `templateId`, `aboutId`, `title`, `config` | Starts with what the record says. `config` needs only what should be different              |
| `update_asset`          | `id`, `config`, `title`, `status`          | Changes the fields it names, each as a whole. `problems` says what does not fit yet         |
| `look_at_asset`         | `id`, `page`                               | Its pages as pictures, six at a time                                                        |
| `finish_asset`          | `id`                                       | Keeps the PDF as it is. `create_download` gives it                                          |
| `refresh_asset`         | `id`                                       | Takes over the latest version of the template                                               |
| `template_guide`        |                                            | How to make templates and design systems, with all types                                    |
| `get_design_system`     | `id`, `source`                             | Its rules and its components                                                                |
| `publish_template`      | `files`, `id`, `designSystemId`            | A new template, or with `id` a new version. Larger ones go through `create_upload`          |
| `publish_design_system` | `files`, `id`                              | The same for a design system                                                                |

How to make a template is in [Templates and design systems](/docs/agents/templates/).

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

| Tool             | Input                 | What it does                                                                                                                                                                                                      |
| ---------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_requests`   | none                  | Takes over comments and messages that call the agent, assigned tasks and started automations. Each is handed out once, and automations one after the other                                                        |
| `answer_request` | `requestId`, `answer` | Finishes a request with an answer below the comment, as a reply to the message, on the task or at the automation. There, `task` asks your person: unite makes the task, and you get the run again once it is done |
