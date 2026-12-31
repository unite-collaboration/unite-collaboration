---

title: Configuration
description: Every setting of the server.
---

The server reads its settings from environment variables. With Docker Compose, write them into `deploy/.env` and start
it again with `docker compose -f deploy/compose.yaml up -d`.

## Needed

| Variable               | Meaning                                                                         |
| ---------------------- | ------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`    | Any long random text, for example from `openssl rand -hex 24`. Only for Compose |
| `PUBLIC_URL`           | Where people open unite. Signing in and links in emails lead there              |
| `MEMBERS`              | Who can join, such as `example.org,anna@gmail.com`                              |
| `S3_ENDPOINT`          | Address of the S3 provider, such as `https://fsn1.your-objectstorage.com`       |
| `S3_REGION`            | Region of the bucket, such as `fsn1`                                            |
| `S3_BUCKET`            | Name of the bucket. It should be private                                        |
| `S3_ACCESS_KEY_ID`     | Access key for the bucket                                                       |
| `S3_SECRET_ACCESS_KEY` | Its secret                                                                      |

:::caution
Postgres takes over `POSTGRES_PASSWORD` only when its volume is created. To change it later, change it in the database
as well.
:::

## Signing in

At least one of these three, see [Signing in](/docs/self-hosting/sign-in/).

| Variable                  | Meaning                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`        | From your [client at Google](/docs/self-hosting/google/)                                |
| `GOOGLE_CLIENT_SECRET`    | Its secret                                                                              |
| `MICROSOFT_TENANT_ID`     | The id of your own tenant at [Microsoft](/docs/self-hosting/microsoft/)                 |
| `MICROSOFT_CLIENT_ID`     | The id of the app you have registered there                                             |
| `MICROSOFT_CLIENT_SECRET` | Its secret                                                                              |
| `OIDC_ISSUER`             | Address of [Keycloak or another](/docs/self-hosting/openid/) that speaks OpenID Connect |
| `OIDC_CLIENT_ID`          | The id of the client there                                                              |
| `OIDC_CLIENT_SECRET`      | Its secret                                                                              |
| `OIDC_NAME`               | What is on the button, such as `Keycloak`                                               |

## Encryption

| Variable         | Default | Meaning                                                                                                                  |
| ---------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| `ENCRYPTION_KEY` | none    | Encrypts the secrets and the voices of people in the database, see below. At least 32 characters: `openssl rand -hex 32` |

Some secrets have to stay readable for unite: the tokens of webhooks and the key with
which it sends notifications. The voices people have named are personal as well. With `ENCRYPTION_KEY`, a copy of the database is not enough to use any of them. Texts and files are not
encrypted by this.

- **Turn it on** at any time: when unite starts, it encrypts what is there. Older backups still contain it as it was.
- **Change it** by putting the new one in front, such as `new,old`. After one start, take the old one out.
- **Keep a copy** apart from your backups. Without the right key, unite does not start. If it is lost, set a new one and run
  [`forget-secrets`](/docs/reference/commands/): people then connect their webhooks and notifications again, and the voices they have named are gone. Nothing else is lost.

## Emails

| Variable    | Default | Meaning                                                                             |
| ----------- | ------- | ----------------------------------------------------------------------------------- |
| `SMTP_URL`  | none    | Such as `smtp://user:password@smtp.example.org:587`. Without it, no emails are sent |
| `MAIL_FROM` | none    | Sender, such as `unite <unite@example.org>`                                         |

## Network

| Variable                | Default                                    | Meaning                                                                        |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------ |
| `TRUSTED_PROXIES`       | `1`                                        | How many proxies are in front of unite. `0` if there is none                   |
| `AGENT_WEBHOOK_ORIGINS` | Claude, ChatGPT, Gemini, Mistral           | Where unite may call the agent of a person. Several with commas between them   |
| `AGENT_CLIENT_ORIGINS`  | `https://claude.ai`, `https://chatgpt.com` | Whose programs may ask a person for access. Several with commas between them   |
| `PUSH_ORIGINS`          | none                                       | Push services besides those of the known browsers. Several with commas between |

The full addresses behind the default of `AGENT_WEBHOOK_ORIGINS` are `https://api.anthropic.com`, `https://api.chatgpt.com`,
`https://generativelanguage.googleapis.com` and `https://api.mistral.ai`. If you have set one of the two yourself, add what is missing there: what you set
takes the place of the default.

## Notifications in the app

For the app for iPhone, iPad and Mac, see [People](/docs/self-hosting/people/#notifications). All of them come from the
Apple Developer account that has signed the app.

| Variable            | Default                       | Meaning                                                                        |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------ |
| `APPLE_PUSH_KEY`    | none                          | The content of the `.p8` file, in one line with `\n` in place of each new line |
| `APPLE_PUSH_KEY_ID` | none                          | The id of this key                                                             |
| `APPLE_TEAM_ID`     | none                          | The id of the team                                                             |
| `APPLE_APP_ID`      | `com.unite-collaboration.app` | The bundle id, if you have built the app under another one                     |

## Search

| Variable       | Default | Meaning                                                                            |
| -------------- | ------- | ---------------------------------------------------------------------------------- |
| `SEARCH_MODEL` | `on`    | `off` saves about 1 GB of memory. The search then finds words, but nothing similar |

## Assets

| Variable  | Default | Meaning                                                                                                |
| --------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `LIBRARY` | `on`    | `off` adds no templates to a new workspace by itself. Everybody can still choose them from the library |

## Without Docker Compose

The image already sets these. They matter only if you run the server in another way.

| Variable       | Default     | Meaning                                                           |
| -------------- | ----------- | ----------------------------------------------------------------- |
| `DATABASE_URL` | none        | Postgres 18 with [pgvector](https://github.com/pgvector/pgvector) |
| `HOST`         | `127.0.0.1` | Address to listen on. `0.0.0.0` in the image                      |
| `PORT`         | `3000`      | Port to listen on                                                 |
| `WEB_ROOT`     | none        | Folder with the built app. `/app/web` in the image                |
| `MODEL_CACHE`  | none        | Folder for the language model. `/app/models` in the image         |

## Settings in the app

Currency, tax rate and the next proposal number are not here: everybody can change them under _Settings_, _Finance_.
