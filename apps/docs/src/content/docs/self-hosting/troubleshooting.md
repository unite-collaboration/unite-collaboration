---

title: Troubleshooting
description: What to look at when something does not work.
---

Start with the log. It says what is wrong in plain words:

```bash
docker compose -f deploy/compose.yaml logs --tail 100 app
```

Whether unite runs and reaches its database is at `/api/health`. The answer should say `"status":"ok"`.

## unite does not start

- **"Set … in deploy/.env":** this setting is missing. See [Configuration](/docs/reference/configuration/).
- **"PUBLIC_URL has to start with https://":** give the whole address, such as `https://unite.example.org`.
- **"TRUSTED_PROXIES has to be a number":** such as `1`.
- **"SMTP_URL has to look like …":** often a character of the password that has to be written as in addresses.
- **"ENCRYPTION_KEY is missing or not the one …":** put back the one you had, or see [Encryption](/docs/reference/configuration/#encryption).
- **"GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET have to be set", "MEMBERS …":** see [Google](/docs/self-hosting/google/).

## The log says "Look at your settings"

unite runs, but something about your settings is not safe or has no effect, such as an address without `https://`, a short
password for the database, or a missing [`ENCRYPTION_KEY`](/docs/reference/configuration/#encryption). Each
line says what to do. No secret is ever in the log.

## People cannot sign in

- **Google says "redirect_uri_mismatch":** the redirect URI at Google has to be `PUBLIC_URL` with
  `/api/session/google/callback` behind it, with the same `https://` and without a slash at the end.
- **Google says "org_internal":** the audience is _Internal_, and this account is not in your Google Workspace.
- **"This Google account cannot join here":** neither its Workspace nor its address is in
  [`MEMBERS`](/docs/self-hosting/google/).
- **"This is not the Google account you use here":** another one belongs to this person or this address. `set-email` changes
  that, see [People and access](/docs/self-hosting/people/).
- **"Signing in with Google does not work right now":** the log says why. The server has to reach
  `oauth2.googleapis.com`.

## Nobody gets emails

- Is `SMTP_URL` set, and `MAIL_FROM` an address your provider lets you send from?
- Special characters in the password have to be written as in addresses, such as `%40` for `@`.
- The log says "An email could not be sent", and why.

## Changes appear only after half a minute

The live connection does not get through, and unite asks for news every 30 seconds instead. Your proxy has to pass
WebSocket connections on `/api/live`.

## Files cannot be added

- **"The S3 bucket cannot be reached":** check the `S3_` settings, and that the access key may use this bucket.
- **Only large ones fail:** your proxy limits uploads. nginx needs `client_max_body_size 200m`.

Files wait on the device until it works, so nobody has to add them again.

## The search finds only exact words

"About something similar" needs the language model. It is downloaded with the first content, about 300 MB, so the
server has to reach `huggingface.co`. With `SEARCH_MODEL=off`, there is none.

## The server runs out of memory

The language model needs about 1 GB. `SEARCH_MODEL=off` saves it, and the search still finds words.

## Everybody has to wait after "Too many attempts"

If all requests seem to come from the same place, the failed attempts of one person slow down others. Set
[`TRUSTED_PROXIES`](/docs/self-hosting/people/) to the number of proxies in front of unite.

## Devices show what is no longer on the server

A backup was restored without telling unite. Run `after-restore`, see [Back up and restore](/docs/self-hosting/backup/).
