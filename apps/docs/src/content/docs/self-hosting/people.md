---

title: People and access
description: Who can join, how to help who is locked out, and how to take access away.
---

People sign in with [the account they have already](/docs/self-hosting/sign-in/). Whoever is in [`MEMBERS`](/docs/self-hosting/sign-in/#decide-who-can-join), usually everybody in your company, joins by
signing in for the first time. _Settings_, _Members_ shows who that is. All they need is the address of unite. Everyone can see and change everything
except private conversations: there are no permissions yet.

An agent can add somebody who has not signed in yet, so that they can already have tasks. _Settings_, _Members_ shows them
as invited. This gives nobody access: they still have to be in `MEMBERS`, and take over what is there when they sign in
with that address, confirmed by the provider, for the first time.

A person belongs to their account there, not to its address. If the account gets another address, nothing changes
here. If somebody gets an address that was used by another person before, they do not become that person.

On the server, you can do the rest:

| Command                            | Purpose                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `list`                             | Everyone, with their address and id                                         |
| `set-email new@example.org "Anna"` | Anna uses the account with this address from now on, and stays who they are |
| `disable "Anna"`                   | Takes away the access of Anna and their agent                               |
| `enable "Anna"`                    | Lets Anna in again                                                          |

**When somebody leaves,** use `disable`, or [take them out of `MEMBERS`](/docs/self-hosting/sign-in/#decide-who-can-join) and start unite again. `disable`
works right away, also for one person of a whole domain. It signs them out everywhere and removes the copies from their devices. To close or suspend their account at the provider is not enough: they could not sign in again, but
would stay signed in where they are.

**Anybody can delete their own account** under _Settings_, _Account_. That removes their address, their picture and all access,
also that of their agent. What they made stays, with their name. Nobody can bring the account back: whoever signs in again
starts as somebody new, as long as they are in `MEMBERS`.

What somebody wrote stays when they are disabled. Open windows are signed out within half a minute.

After a hundred failed attempts to sign in, the place they came from has to wait up to a quarter of an hour.
For that, unite has to know where requests come from. It believes one proxy in front of it. Set
`TRUSTED_PROXIES` if there are more, such as a CDN in front of Caddy, or `0` if there is none.

## Notifications

What is new in the inbox and in messages appears on the devices of a person, if they turn that on in their settings. What
is in the inbox and they do not open within an hour, they get as an email, one for everything. There is nothing to set up. On
iPhones and iPads, unite has to be on the home screen first.

The messages go through the push service of the browser, such as Google, Mozilla or Apple. They are
encrypted, so the service cannot read them. Emails contain the title of a record, but not what was written.

**The app for iPhone, iPad and Mac** shows what is new as long as it is running. To reach it when it is closed, the server needs
[a key from Apple](/docs/reference/configuration/#notifications-in-the-app), which belongs to whoever has signed the app. Apple can
read these messages, so they only say who did what, such as "Anna assigned you" or "Anna wrote to you", and never what it is about.

## Name, picture and language

The name comes from where somebody signs in, and with Google the picture as well. Under _Settings_, _Account_, people can choose another picture, and go back
to the one from Google.

unite speaks English and German. It follows the browser, unless somebody chooses a language under _Settings_,
_Language and theme_. Emails and notifications come in the same language.
