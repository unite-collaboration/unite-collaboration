# HTTP API

What the app and scripts talk to.

Agents should use [MCP](../../apps/docs/src/content/docs/reference/mcp-tools.md). This page is for clients and scripts that work with the same
interface as the app.

> [!CAUTION]
> The interface may change with every version. The shapes of all requests and answers are in
> [`packages/contracts`](https://github.com/unite-collaboration/unite-collaboration/tree/main/packages/contracts/src).

## Sign in

Send the token of an [agent](../../apps/docs/src/content/docs/agents/connect.md) with every request. Browsers use a cookie instead.
What a person allowed their own agent opens only `/api/mcp`.

```bash
curl https://unite.example.org/api/sync/pull -H "Authorization: Bearer <token>"
```

An answer with status 401 and `{"accessEnded":true}` means that somebody took this access away for good.

## Read and change records

| Request                                  | What it does                                          |
| ---------------------------------------- | ----------------------------------------------------- |
| `GET /api/sync/pull?cursor=0`            | Everything that changed after `cursor`, in order      |
| `POST /api/sync/push`                    | Up to 200 changes, each applied or refused on its own |
| `GET /api/entities/:id/history`          | The history of a record                               |
| `GET /api/entities/:id/history/:version` | What a version changed                                |
| `GET /api/search?text=…`                 | Records that contain the words. Also `type`, `limit`  |
| `GET /api/search/related?text=…`         | Records about something similar                       |

Two more are for the buttons of a notification, and only for people:

| Request                     | What it does                                                     |
| --------------------------- | ---------------------------------------------------------------- |
| `POST /api/inbox/:id/done`  | Ticks off an entry of your own inbox                             |
| `POST /api/inbox/:id/reply` | Answers what it is about, with `{"text": "…"}`, and ticks it off |

A change names its operation, `create`, `update`, `edit`, `delete`, `restore` or `erase`, and the record:

```bash
curl https://unite.example.org/api/sync/push \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{
    "mutations": [{
      "id": "6f1c1c5e-3f0e-4c35-9d0a-0d3b3f0c7a11",
      "op": "create",
      "type": "task",
      "entityId": "a3b9a1de-52a7-4d3e-8b55-7a9f0c4f2d22",
      "data": { "title": "Order paper", "status": "next" }
    }]
  }'
```

```json
{ "results": [{ "id": "6f1c1c5e-3f0e-4c35-9d0a-0d3b3f0c7a11", "status": "applied" }] }
```

Make up both ids yourself, as random UUIDs. Sending the same change twice applies it once, so try again whenever
an answer gets lost. A change that is refused comes back with `"status": "rejected"` and a `reason`.

`pull` answers with `entities`, `erased`, `edits`, `actors` and a new `cursor`. While `more` is true, ask again with that
cursor. Send back the `epoch` as well: if `reset` is true, drop what you have, because the answer starts from the beginning.

## Files

| Request                      | What it does                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `PUT /api/blobs/:hash`       | Uploads content as `application/octet-stream`, named by its SHA-256 hash                     |
| `PUT /api/uploads/:secret`   | Takes one file. The address is from `create_upload`, and is the access                       |
| `GET /api/downloads/:secret` | Gives one original. The address is from `create_download`, and is the access, for 15 minutes |
| `GET /api/uploads/:secret`   | How far an import is that was sent there                                                     |
| `GET /api/files/:id/content` | The content of a file. Parts of it with `Range`                                              |
| `GET /api/files/:id/preview` | A small picture of it                                                                        |
| `GET /api/invoices/:id/pdf`  | An invoice as a PDF, with the electronic one inside. `?download` saves it                    |
| `GET /api/assets/:id/pdf`    | An asset as a PDF, or `422` with what is wrong with it. `/pages` has pictures of its pages   |
| `POST /api/releases`         | Takes the ZIP of a template or a design system: `?kind=template&designSystemId=…`            |
| `GET /api/actors/:id/photo`  | The face of a member, if `photo` of the actor is not `null`                                  |

Upload the content first, then create a record of the type `file` with its `hash` and `size`.

## Hear about changes

`/api/live` is a WebSocket. After `welcome`, it sends `changed` whenever there is something to pull, and `presence`,
`moved` and `left` for who is where: `focus` is the record and the field, `place` the part of the app, such as
`finances`. Send `{"event":"focus","data":…}` and `{"event":"place","data":…}` to say where you are. A `focus` is only
shown to those who may see the record. If it closes with 4401, the token is not valid.

## Is it running?

`GET /api/health` needs no token. Its `status` is `ok` if unite reaches its database. The apps for iOS and macOS also
read who answers there (`name`), whether they can sign in (`apps`), and where the server wants to be opened (`address`).
