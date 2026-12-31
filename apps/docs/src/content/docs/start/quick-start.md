---

title: Quick start
description: unite on your own computer in a few minutes.
---

To look around without installing anything, [open the demo](/demo/). To try the real thing, you
need [Docker](https://docs.docker.com/get-started/get-docker/) and an S3 bucket for files.

1. Get unite and make a file for the settings:

   ```bash
   git clone https://github.com/unite-collaboration/unite-collaboration.git
   cd unite-collaboration
   cp deploy/.env.example deploy/.env
   ```

2. Make a client where people sign in, for example at Google, as in [Google](/docs/self-hosting/google/), with
   `http://localhost:3000/api/session/google/callback` as its redirect URI.

3. Fill in `POSTGRES_PASSWORD`, the `S3_` settings, both `GOOGLE_` settings and `MEMBERS` in `deploy/.env`. `MEMBERS` is
   your own address, or the domain of your company. Leave the rest as it is.

4. Start it. The first time takes a few minutes, because everything is built.

   ```bash
   docker compose -f deploy/compose.yaml up -d --build --wait
   ```

5. Open `http://localhost:3000` and sign in.

You are in. Go on with [First steps](/docs/start/first-steps/), or make it available for others with
[Install](/docs/self-hosting/install/).

:::note
No bucket at hand? Everything except files works anyway. The `S3_` settings must not be empty, but they need not lead
anywhere.
:::
