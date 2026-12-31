---

title: Google
description: Let people sign in with Google.
---

For this, Google has to know your server. It takes about ten minutes, once. Do it in the
[Google Cloud console](https://console.cloud.google.com), with an account of your company:

1. **Create a project** for unite.
2. **Fill in the consent screen** under _Google Auth Platform_. As the audience, choose **Internal** if all members
   are in the same Google Workspace, otherwise **External**, and publish the app. unite needs no scopes besides who somebody is.
3. **Create a client** of the type _Web application_. Its authorized redirect URI is `PUBLIC_URL` with
   `/api/session/google/callback` behind it, exactly:

   ```text
   https://unite.example.org/api/session/google/callback
   ```

4. **Copy** its id and secret into `deploy/.env`:

   ```bash
   GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-…
   ```

Then [decide who can join](/docs/self-hosting/sign-in/#decide-who-can-join).

## Who belongs to your company

A domain in `MEMBERS` lets in everybody whose Google account belongs to the Workspace of this domain. If your company has several
domains, name each of them. A single address has to be at Gmail or in a Google Workspace.

An account with an address of your company is not enough: anybody could have made one years ago and would keep it after
leaving. Google has to confirm that the account belongs to the company.
