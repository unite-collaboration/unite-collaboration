---

title: Troubleshooting
description: What to look at when something does not work.
---

Start with the log. It says what is wrong in plain words:

```bash
docker compose -f deploy/compose.yaml logs --tail 100 app
```

Whether unite runs and reaches its database is at `/api/health`. The answer should be `{"status":"ok"}`.

## unite does not start

- **"Set … in deploy/.env":** this setting is missing. See [Configuration](/docs/reference/configuration/).
- **"PUBLIC_URL has to start with https://":** give the whole address, such as `https://unite.example.org`.
- **"TRUSTED_PROXIES has to be a number":** such as `1`.

## People cannot sign in with their passkey

Passkeys belong to the domain in `PUBLIC_URL`, and need HTTPS except on `localhost`. After moving to another domain,
people without a password need _I cannot sign in_, or a link from `reset-password`.

## Nobody gets emails

- Is `SMTP_URL` set, and `MAIL_FROM` an address your provider lets you send from?
- Special characters in the password have to be written as in addresses, such as `%40` for `@`.
- The log says "An email could not be sent", and why.

Without emails, `invite` and `reset-password` print links on the server.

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

## Everybody has to wait after a wrong password

If all requests seem to come from the same place, ten wrong passwords by one person slow down others. Set
[`TRUSTED_PROXIES`](/docs/self-hosting/people/) to the number of proxies in front of unite.

## Devices show what is no longer on the server

A backup was restored without telling unite. Run `after-restore`, see [Back up and restore](/docs/self-hosting/backup/).
