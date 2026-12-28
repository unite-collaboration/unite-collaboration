# Security

## Report a weakness

Please do not open an issue or a pull request for it: both are public at once. Report it privately with
[Report a vulnerability](https://github.com/unite-collaboration/unite-collaboration/security/advisories/new) on GitHub, under _Security_, _Advisories_.

Say what somebody could do with it, which version you looked at, and how to see it, best with a server of your own and invented data.
Please do not try anything on servers of others, and give us time to fix it before you publish it.

## What gets fixed

Only the newest version. Update with [these steps](apps/docs/src/content/docs/self-hosting/update.md).

## What is meant to be so

- Everybody who has joined can see and change everything except private conversations. There are no permissions yet.
- Claude can do whatever its person can, once they have allowed it. It should treat what it reads as information, but no program can
  guarantee that a text never talks it into something.
- Whoever runs the server can read everything that is stored there.
