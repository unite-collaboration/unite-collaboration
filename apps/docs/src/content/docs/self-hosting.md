---

title: Self-hosting
description: Run unite on your own server.
---

unite is one container plus Postgres, and keeps files in an S3 bucket. You need:

- Docker with Compose, and about 4 GB of memory (2 GB with `SEARCH_MODEL=off`)
- a private bucket at any S3 provider, with an access key for it
- a domain with HTTPS if anyone uses unite from another computer

## Install

```bash
git clone https://github.com/unite-collaboration/unite-collaboration.git
cd unite-collaboration
cp deploy/.env.example deploy/.env
```

Fill in `deploy/.env`. At Hetzner, create a bucket with private visibility and an access key under
_Object Storage_. The region is the start of the endpoint, such as `fsn1`. Then start it:

```bash
docker compose -f deploy/compose.yaml up -d --build --wait
```

unite now listens on port 3000, reachable only from the server itself. If the bucket cannot be reached,
the log says so (`docker compose -f deploy/compose.yaml logs app`). Everything except files works
anyway.

The model for finding similar things is downloaded with the first content, about 300 MB from Hugging
Face. Nothing you store is sent there: the model runs on your server.

## Add HTTPS

Browsers allow offline use only over HTTPS (or on `localhost`), so put a reverse proxy in front. With
[Caddy](https://caddyserver.com), this is the whole configuration, certificates included:

```text
unite.example.org {
  reverse_proxy 127.0.0.1:3000
}
```

Other proxies must pass WebSocket connections on `/api/live` and accept uploads of up to 200 MB (nginx:
`client_max_body_size 200m`).

## Add people

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js add-human "Anna"
```

The command prints an access token once. Anna signs in with it. Everyone you add can see and change
everything except private conversations: there are no permissions yet.

The same way, `list` shows everyone, `new-token "Anna"` replaces a token that was lost, and
`disable "Anna"` takes away the access of Anna and their agent. Open windows are signed out within
half a minute. What they wrote stays, and `new-token` lets them in again.

## Protect devices

Every browser holds a copy of the workspace, and unite does not encrypt it. Turn on disk encryption
(FileVault, BitLocker or that of the phone) and a screen lock on every device.

- **Shared devices:** _Sign out_ in the profile removes the copy. Closing the window does not.
- **Lost devices, and people who leave:** `disable` removes the copy as soon as unite is open on the
  device and reaches the server, also changes that were not sent. A device that stays offline keeps it.
- After `disable`, do not run `new-token` right away: the old token is then unknown, and a device that
  has not been online since is only signed out and keeps its copy.

## Update

```bash
git pull
docker compose -f deploy/compose.yaml up -d --build --wait
```

Database changes are applied when the app starts.

If you come from a version without files, add the `S3_` settings from `deploy/.env.example` to your
`deploy/.env` first.

## Back up and restore

```bash
docker compose -f deploy/compose.yaml exec -T postgres pg_dump -U unite -Fc unite > unite.dump
```

Copy the bucket as well, after the database, and do not remove from the copy what is gone from the
bucket: an older backup of the database may still need it. unite never changes what is in the bucket,
but removes files that were deleted for good.

What was deleted for good is still in older backups, and in the bucket if its provider keeps old
versions. If it has to be gone everywhere, delete it there too.

The backup contains the webhook tokens of everyone who has connected their Claude. Keep it private.

To restore, stop the app, load the backup, then tell unite that its history was reset:

```bash
docker compose -f deploy/compose.yaml stop app
docker compose -f deploy/compose.yaml exec -T postgres \
  pg_restore -U unite -d unite --clean --if-exists < unite.dump
docker compose -f deploy/compose.yaml run --rm app node dist/cli.js after-restore
docker compose -f deploy/compose.yaml start app
```

Do not skip `after-restore`. Without it, browsers keep data that is no longer on the server.
