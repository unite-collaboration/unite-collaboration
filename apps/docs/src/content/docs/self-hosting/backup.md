---

title: Back up and restore
description: What to copy, and how to bring it back.
---

## Back up

```bash
docker compose -f deploy/compose.yaml exec -T postgres pg_dump -U unite -Fc unite > unite.dump
```

Copy the bucket as well, after the database, and do not remove from the copy what is gone from the
bucket: an older backup of the database may still need it. unite never changes what is in the bucket,
but removes files that were deleted for good.

What was deleted for good is still in older backups, and in the bucket if its provider keeps old
versions. If it has to be gone everywhere, delete it there too.

The backup contains everything people have written, also in private, the webhook tokens of everyone who has connected their
Claude, what people allowed at Google, and the key with which unite sends notifications. With
[`ENCRYPTION_KEY`](/docs/reference/configuration/#encryption), these secrets are encrypted in it, but the texts are not. Encrypt it before it leaves the
server, for example with [age](https://age-encryption.org), and keep `deploy/.env` somewhere else. You need it to restore, and only together with
`GOOGLE_CLIENT_SECRET` does it open the emails and calendars of your members.

## Restore

To restore, stop the app, load the backup, then tell unite that its history was reset:

```bash
docker compose -f deploy/compose.yaml stop app
docker compose -f deploy/compose.yaml exec -T postgres \
  pg_restore -U unite -d unite --clean --if-exists < unite.dump
docker compose -f deploy/compose.yaml run --rm app node dist/cli.js after-restore
docker compose -f deploy/compose.yaml start app
```

:::caution
Do not skip `after-restore`. Without it, browsers keep data that is no longer on the server.
:::
