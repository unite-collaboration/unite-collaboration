---

title: Install
description: Run unite on your own server.
---

unite is one container plus Postgres, and keeps files in an S3 bucket. You need:

- Docker with Compose, and about 4 GB of memory (2 GB with `SEARCH_MODEL=off`)
- a private bucket at any S3 provider, with an access key for it
- a [client at Google](/docs/self-hosting/google/), because everybody signs in with their Google account
- a domain with HTTPS if anyone uses unite from another computer

## Get it running

```bash
git clone https://github.com/unite-collaboration/unite-collaboration.git
cd unite-collaboration
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Fill in `deploy/.env`. At Hetzner, create a bucket with private visibility and an access key under
_Object Storage_. The region is the start of the endpoint, such as `fsn1`.
How to get the settings for Google is in [Google](/docs/self-hosting/google/). `PUBLIC_URL` is where people open unite. Then
start it:

```bash
docker compose -f deploy/compose.yaml up -d --build --wait
```

unite now listens on port 3000, reachable only from the server itself. Look at its log once
(`docker compose -f deploy/compose.yaml logs app`): what is not safe about your settings is there, after "Look at your settings". If the bucket cannot be reached,
the log says so (`docker compose -f deploy/compose.yaml logs app`). Everything except files works
anyway.

The model for finding similar things is downloaded with the first content, about 300 MB from Hugging
Face. Nothing you store is sent there: the model runs on your server.

Open the address from `PUBLIC_URL` and sign in with Google. Everybody in `MEMBERS` can do the same.

## Add HTTPS

Browsers allow offline use only over HTTPS (or on `localhost`), so put a reverse proxy in front. With
[Caddy](https://caddyserver.com), this is the whole configuration, certificates included:

```text
unite.example.org {
  reverse_proxy 127.0.0.1:3000
  header Strict-Transport-Security "max-age=31536000"
}
```

With the last line, browsers never open this domain without HTTPS again. Leave it out if something else on the same domain
needs plain HTTP. Do not open port 3000 to the internet: whoever gets past the proxy could pretend to come from anywhere.

Other proxies must pass WebSocket connections on `/api/live` and accept uploads of up to 200 MB (nginx:
`client_max_body_size 200m`).

## Send emails

unite sends an email when something in the inbox stays unopened. Any SMTP server works: that of your mail provider, or a service for sending. Set in `deploy/.env`:

```bash
SMTP_URL=smtp://user:password@smtp.example.org:587
MAIL_FROM=unite <unite@example.org>
```

Special characters in the password
have to be written as in addresses, such as `%40` for `@`. Port 465 needs `smtps://`. Over the internet,
unite only sends encrypted.

Without `SMTP_URL`, everything else works.

## What is next

- [Add people](/docs/self-hosting/people/)
- [Back up](/docs/self-hosting/backup/) before you rely on it
- All settings are in [Configuration](/docs/reference/configuration/)
