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

## Send emails

Invitations, lost passkeys and passwords, and every change of a password or address need an email. Any SMTP server
works: that of your mail provider, or a service for sending. Set in `deploy/.env`:

```bash
PUBLIC_URL=https://unite.example.org
SMTP_URL=smtp://user:password@smtp.example.org:587
MAIL_FROM=unite <unite@example.org>
```

`PUBLIC_URL` is where people open unite. The links in emails lead there, and passkeys belong to it. Special characters in the password
have to be written as in addresses, such as `%40` for `@`. Port 465 needs `smtps://`. Over the internet,
unite only sends encrypted.

Without `SMTP_URL`, everything else works. Whoever invites somebody then gets the link to hand over, and
whoever cannot sign in gets a link from the server.

## Add people

Nobody can register: people join through an invitation. The first one is made on the server:

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js invite anna@example.org "Anna"
```

It prints a link with which Anna joins. From then on, everyone can invite others in the
settings. An invitation works once, for 7 days. Everyone can see and change everything except private
conversations: there are no permissions yet.

People sign in with a passkey, which is their face, their finger or the PIN of their device, or with a
password. Both can be changed in the settings, always after showing who they are once more:

- **Passkeys** can be added and removed. An email tells of it. Whoever has one can remove the password.
- **A new password** counts after a click in an email, and signs out all other devices.
- **A new email address** counts after a click in an email to that address. The old address hears about it.
- **I cannot sign in** on the sign-in page sends a link to start over. It replaces the password and all
  passkeys, and signs out all devices.

Passkeys belong to the domain in `PUBLIC_URL`. If you move unite to another domain, all of them stop working,
and everybody without a password needs _I cannot sign in_. They need HTTPS, except on `localhost`.

On the server, you can help when somebody is locked out:

| Command                            | Purpose                                                    |
| ---------------------------------- | ---------------------------------------------------------- |
| `list`                             | Everyone, with their address and id                        |
| `reset-password "Anna"`            | Prints a link to start over with a new passkey or password |
| `set-email new@example.org "Anna"` | For a lost mailbox. Passkeys and password stay the same    |
| `disable "Anna"`                   | Takes away the access of Anna and their agent              |
| `enable "Anna"`                    | Lets Anna in again, as before                              |

What somebody wrote stays when they are disabled. Open windows are signed out within half a minute.

After ten wrong passwords for an address, the place they came from has to wait up to a quarter of an hour.
For that, unite has to know where requests come from. It believes one proxy in front of it. Set
`TRUSTED_PROXIES` if there are more, such as a CDN in front of Caddy, or `0` if there is none.

## Notifications

What is new in the inbox appears on the devices of a person, if they turn that on in their settings. What
they do not open within an hour, they get as an email, one for everything. There is nothing to set up. On
iPhones and iPads, unite has to be on the home screen first.

The messages go through the push service of the browser, such as Google, Mozilla or Apple. They are
encrypted, so the service cannot read them. Emails contain the title of a record, but not what was written.

## Protect devices

Every browser holds a copy of the workspace, and unite does not encrypt it. Turn on disk encryption
(FileVault, BitLocker or that of the phone) and a screen lock on every device.

- **Shared devices:** _Sign out_ in the menu with your name removes the copy. Closing the window does not.
- **Lost devices:** sign them out in the settings under _Devices_. That removes the copy as soon as
  unite is open there and reaches the server, also changes that were not sent. A device that stays offline
  keeps it.
- **A new password** signs out the other devices but leaves their copy, so that no work is lost. They stay in
  the list, where you can still remove it.
- **People who leave:** `disable` removes the copy from all their devices in the same way.
- A device that was not used for three months has to sign in again.

## Update

```bash
git pull
docker compose -f deploy/compose.yaml up -d --build --wait
```

Database changes are applied when the app starts.

If you come from a version where people signed in with an access token, add `PUBLIC_URL` and the settings for
emails from `deploy/.env.example` to your `deploy/.env`. Everybody stays signed in where they are. Give each
of them an account with `set-email anna@example.org "Anna"`, which prints a link to choose a passkey or password. Do that
soon: the old token no longer signs in anywhere else.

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

The backup contains the webhook tokens of everyone who has connected their Claude, and the key with which
unite sends notifications. Keep it private.

To restore, stop the app, load the backup, then tell unite that its history was reset:

```bash
docker compose -f deploy/compose.yaml stop app
docker compose -f deploy/compose.yaml exec -T postgres \
  pg_restore -U unite -d unite --clean --if-exists < unite.dump
docker compose -f deploy/compose.yaml run --rm app node dist/cli.js after-restore
docker compose -f deploy/compose.yaml start app
```

Do not skip `after-restore`. Without it, browsers keep data that is no longer on the server.
