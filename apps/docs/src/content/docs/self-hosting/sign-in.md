---

title: Signing in
description: Choose where people sign in, and decide who can join.
---

unite has no passwords, and nobody has to be invited: whoever belongs to your company signs in with the account they have already, and
joins. Set up at least one of these:

- [Google](/docs/self-hosting/google/)
- [Microsoft](/docs/self-hosting/microsoft/), for companies with Microsoft 365 or Entra ID
- [Keycloak and others](/docs/self-hosting/openid/) that speak OpenID Connect, such as Authentik

With several, people choose on the sign-in page. Only what is set in `deploy/.env` is offered and accepted: to turn one off, remove its variables and start unite
again. Whoever has signed in there before stays signed in on that device until their session ends.

The [apps for iPhone, iPad and Mac](/docs/using/apps/) need nothing else: they sign in through your server, with the same client and
the same redirect URI. For anything but Google, they have to be up to date.

## Decide who can join

`MEMBERS` in `deploy/.env` contains domains, single addresses or both:

```bash
MEMBERS=example.org,anna@gmail.com
```

- **A domain** lets in everybody of this company. If yours has several domains, name each of them. With Google, the account has to
  belong to [the Workspace of the domain](/docs/self-hosting/google/#who-belongs-to-your-company).
- **An address** lets in one person.

Whoever signs in for the first time joins right away, with the name from their account. All they need is
the address of unite. If they change their name there, it changes here the next time they sign in.

Whoever is removed from `MEMBERS` is signed out everywhere when unite starts again, together with their agent, and their
devices remove their copy. The log says who that was. Once they are in `MEMBERS` again, they sign in as before.

- If nobody who has access is in `MEMBERS`, that is probably a typing error: nobody is signed out, and the log says so.
- Whoever has not signed in since unite knows this keeps the copy on their device until they sign in again or you use
  [`disable`](/docs/self-hosting/people/).

## Several accounts for one person

A person belongs to the account they have signed in with first, not to its address. If they sign in elsewhere with the same address, unite
does not believe that by itself: they sign in as before, and connect the other one under _Settings_, _Account_.

To move everybody from one provider to another, set up both for a while, and let people connect the new one. For whoever
missed it, use [`set-email`](/docs/self-hosting/people/).

## What unite gets

Who somebody is: name, address and company, and from Google the picture. unite asks for nothing else, so it can read neither emails nor calendars, and it
keeps no access to anybody's account.

Whoever wants to work with emails or appointments connects them to their own agent, see
[Automations](/docs/using/automations/#emails-and-appointments). That works with every provider the agent has a connector for.
