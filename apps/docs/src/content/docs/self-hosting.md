---

title: Self-hosting
description: Run unite on your own server.
---

unite is one container plus Postgres. You need Docker with Compose, and a domain with HTTPS if anyone
uses it from another computer.

## Install

```bash
git clone https://github.com/unite-collaboration/unite-collaboration.git
cd unite-collaboration
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/.env
docker compose -f deploy/compose.yaml up -d --build --wait
```

unite now listens on port 3000, reachable only from the server itself.

## Add HTTPS

Browsers allow offline use only over HTTPS (or on `localhost`), so put a reverse proxy in front. With
[Caddy](https://caddyserver.com), this is the whole configuration, certificates included:

```text
unite.example.org {
  reverse_proxy 127.0.0.1:3000
}
```

Other proxies must pass WebSocket connections on `/api/live`.

## Add people

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js add-human "Anna"
```

The command prints an access token once. Anna signs in with it. Everyone you add can see and change
everything: there are no permissions yet, and no command to revoke a token.

## Update

```bash
git pull
docker compose -f deploy/compose.yaml up -d --build --wait
```

Database changes are applied when the app starts.

## Back up and restore

```bash
docker compose -f deploy/compose.yaml exec -T postgres pg_dump -U unite -Fc unite > unite.dump
```

To restore, stop the app, load the backup, then tell unite that its history was reset:

```bash
docker compose -f deploy/compose.yaml stop app
docker compose -f deploy/compose.yaml exec -T postgres \
  pg_restore -U unite -d unite --clean --if-exists < unite.dump
docker compose -f deploy/compose.yaml run --rm app node dist/cli.js after-restore
docker compose -f deploy/compose.yaml start app
```

Do not skip `after-restore`. Without it, browsers keep data that is no longer on the server.
