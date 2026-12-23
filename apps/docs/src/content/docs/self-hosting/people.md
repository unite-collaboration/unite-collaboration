---

title: People and access
description: Invite people, help who is locked out, and take access away.
---

Nobody can register: people join through an invitation. The first one is made on the server:

```bash
docker compose -f deploy/compose.yaml exec app node dist/cli.js invite anna@example.org "Anna"
```

It prints a link with which Anna joins. From then on, everyone can invite others in the
settings. An invitation works once, for 7 days. Everyone can see and change everything except private
conversations: there are no permissions yet.

People sign in with a passkey, which is their face, their finger or the PIN of their device, or with a
password. Both can be changed in the settings, always after showing who they are once more:

- **Passkeys** can be added and removed. An email tells of it. Whoever has one can remove the password.
- **A new password** counts after a click in an email, and signs out all other devices.
- **A new email address** counts after a click in an email to that address. The old address hears about it.
- **I cannot sign in** on the sign-in page sends a link to start over. It replaces the password and all
  passkeys, and signs out all devices.

Passkeys belong to the domain in `PUBLIC_URL`. If you move unite to another domain, all of them stop working,
and everybody without a password needs _I cannot sign in_. They need HTTPS, except on `localhost`.

On the server, you can help when somebody is locked out:

| Command                            | Purpose                                                    |
| ---------------------------------- | ---------------------------------------------------------- |
| `list`                             | Everyone, with their address and id                        |
| `reset-password "Anna"`            | Prints a link to start over with a new passkey or password |
| `set-email new@example.org "Anna"` | For a lost mailbox. Passkeys and password stay the same    |
| `disable "Anna"`                   | Takes away the access of Anna and their agent              |
| `enable "Anna"`                    | Lets Anna in again, as before                              |

What somebody wrote stays when they are disabled. Open windows are signed out within half a minute.

After ten wrong passwords for an address, the place they came from has to wait up to a quarter of an hour.
For that, unite has to know where requests come from. It believes one proxy in front of it. Set
`TRUSTED_PROXIES` if there are more, such as a CDN in front of Caddy, or `0` if there is none.

## Notifications

What is new in the inbox appears on the devices of a person, if they turn that on in their settings. What
they do not open within an hour, they get as an email, one for everything. There is nothing to set up. On
iPhones and iPads, unite has to be on the home screen first.

The messages go through the push service of the browser, such as Google, Mozilla or Apple. They are
encrypted, so the service cannot read them. Emails contain the title of a record, but not what was written.
