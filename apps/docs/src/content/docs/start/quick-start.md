---

title: Quick start
description: unite on your own computer in a few minutes.
---

To look around without installing anything, use the parts of the app [on the website](/). To try the real thing, you
need [Docker](https://docs.docker.com/get-started/get-docker/) and an S3 bucket for files.

1. Get unite and make a file for the settings:

   ```bash
   git clone https://github.com/unite-collaboration/unite-collaboration.git
   cd unite-collaboration
   cp deploy/.env.example deploy/.env
   ```

2. Fill in `POSTGRES_PASSWORD` and the `S3_` settings in `deploy/.env`. Leave the rest as it is.

3. Start it. The first time takes a few minutes, because everything is built.

   ```bash
   docker compose -f deploy/compose.yaml up -d --build --wait
   ```

4. Invite yourself:

   ```bash
   docker compose -f deploy/compose.yaml exec app node dist/cli.js invite you@example.org "Your name"
   ```

5. Open the link it prints, and choose a passkey or a password.

You are in. Go on with [First steps](/docs/start/first-steps/), or make it available for others with
[Install](/docs/self-hosting/install/).

:::note
No bucket at hand? Everything except files works anyway. The `S3_` settings must not be empty, but they need not lead
anywhere.
:::
