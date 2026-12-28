---

title: Google
description: Let people sign in with Google, and decide who can join.
---

Everybody signs in with their Google account. unite has no passwords, and nobody has to be invited: whoever
belongs to your company can join. For that, Google has to know your server. This takes about ten minutes, once.

## Make a client at Google

Do this in the [Google Cloud console](https://console.cloud.google.com), with an account of your company:

1. **Create a project** for unite.
2. **Turn on** the _Gmail API_ and the _Google Calendar API_ under _APIs & Services_, _Library_.
3. **Fill in the consent screen** under _Google Auth Platform_. As the audience, choose **Internal** if all members
   are in the same Google Workspace.
4. **Create a client** of the type _Web application_. Its authorized redirect URI is `PUBLIC_URL` with
   `/api/session/google/callback` behind it, exactly:

   ```text
   https://unite.example.org/api/session/google/callback
   ```

5. **Copy** its id and secret into `deploy/.env`:

   ```bash
   GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-…
   ```

:::caution
Without a Google Workspace, or with members outside of it, the audience has to be _External_. Google then shows a warning
before people sign in, allows at most 100 of them, and as long as the app is in _Testing_, forgets after seven days what they
allowed. To get rid of that, Google has to verify the app, because reading emails is a restricted permission.
:::

The [apps for iPhone, iPad and Mac](/docs/using/apps/) need nothing else at Google: they sign in through your server, with
the same client and the same redirect URI.

## Decide who can join

`MEMBERS` in `deploy/.env` contains domains, single addresses or both:

```bash
MEMBERS=example.org,anna@gmail.com
```

- **A domain** lets in everybody whose Google account belongs to the Workspace of this domain. If your company has several
  domains, name each of them.
- **An address** lets in one person. It has to be at Gmail or in a Google Workspace.

Whoever signs in for the first time joins right away, with the name from Google. All they need is
the address of unite. If they change their name at Google, it changes here the next time they sign in.

An account with an address of your company is not enough: anybody could have made one years ago and would keep it after
leaving. Google has to confirm that the account belongs to the company.

Whoever is removed from `MEMBERS` is signed out everywhere when unite starts again, together with their Claude, and their
devices remove their copy. The log says who that was. Once they are in `MEMBERS` again, they sign in as before.

- If nobody who has access is in `MEMBERS`, that is probably a typing error: nobody is signed out, and the log says so.
- Whoever has not signed in since unite knows this keeps the copy on their device until they sign in again or you use
  [`disable`](/docs/self-hosting/people/).

## What unite may do

When signing in, Google also asks whether unite may

- read emails,
- read calendars,
- create and change events, with a link for Google Meet.

Everybody can leave out any of it and still sign in. _Settings_, _Account_ shows what somebody allowed. There, they can allow
the rest later, or take it back at Google.

With the first two, the page of a contact or a company shows what was written and arranged with them, see
[Contacts and companies](/docs/using/contacts/). unite looks for the addresses that are entered there, and only when somebody opens
the page. The answers are kept in memory for a minute and never stored. Everybody sees only their own, until they decide to share them.
unite does not create events yet.

The permission is in the database, and works only together with `GOOGLE_CLIENT_SECRET`. Keep the two apart in your backups.
