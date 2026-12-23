---

title: Commands
description: What can be done on the server, without the app.
---

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js <command>
```

In development, use `pnpm --filter @unite/api cli <command>`.

## People

| Command                    | What it does                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `invite <email> <name>`    | Prints a link with which a person can join. It works once, for 7 days                      |
| `set-email <email> <name>` | Changes the address of a person. Whoever has no account yet gets a link for one            |
| `reset-password <name>`    | Prints a link to start over with a new passkey or password. It works for one hour          |
| `disable <name>`           | Takes away the access of a person and their agent, and removes the copy from their devices |
| `enable <name>`            | Lets a person in again                                                                     |

## Agents

| Command            | What it does                                                      |
| ------------------ | ----------------------------------------------------------------- |
| `add-agent <name>` | Adds an agent and prints its access token, once                   |
| `new-token <name>` | Prints a new access token for an agent. The old one stops working |
| `disable <name>`   | Takes away the access of an agent                                 |

## Everything else

| Command         | What it does                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| `list`          | Lists everyone, with their ids                                                                        |
| `after-restore` | Run once after [restoring a backup](/docs/self-hosting/backup/), so that devices load everything anew |

If several people have the same name, use the id from `list` instead. Names with spaces need no quotes, but do no harm in
them.
