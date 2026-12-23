---

title: Update
description: Get the newest version.
---

```bash
git pull
docker compose -f deploy/compose.yaml up -d --build --wait
```

Database changes are applied when the app starts.

Devices notice the new version by themselves and load their copy anew. [Back up](/docs/self-hosting/backup/)
first: there is no way back to an older version once the database has changed.

## From older versions

**From a version where people signed in with an access token:** add `PUBLIC_URL` and the settings for
emails from `deploy/.env.example` to your `deploy/.env`. Everybody stays signed in where they are. Give each
of them an account with `set-email anna@example.org "Anna"`, which prints a link to choose a passkey or password. Do that
soon: the old token no longer signs in anywhere else.

**From a version without files:** add the `S3_` settings from `deploy/.env.example` to your
`deploy/.env` first.
