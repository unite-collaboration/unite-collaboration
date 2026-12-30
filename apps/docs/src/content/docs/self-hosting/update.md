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

**From a version with passwords, passkeys or access tokens for people:** first [connect Google](/docs/self-hosting/google/), and
add `PUBLIC_URL`, the `GOOGLE_` settings and `MEMBERS` to your `deploy/.env`. unite does not start without them. The update
removes all passwords, passkeys and open invitations for good.

Everybody stays signed in where they are, and stays the same person:

- Whoever has the same address at Google just signs in with it.
- Whoever has another one chooses _Connect Google_ in the settings under _Account_, while they are still signed in.
- For whoever is signed out already, use `set-email anna@example.org "Anna"` with their address at Google **before** they sign
  in. Otherwise they join as somebody new.

**From a version that showed emails and appointments:** unite does not read them any more, and the update removes the access to them from the
database. Older backups still contain it. To end it at Google as well, everybody removes unite under
[their connections](https://myaccount.google.com/connections) and signs in again. In the Google Cloud console, you can turn off the Gmail API and the Google
Calendar API and take their scopes out of the consent screen.

**From a version without files:** add the `S3_` settings from `deploy/.env.example` to your
`deploy/.env` first.
