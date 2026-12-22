---

title: Bring your own Claude
description: Call your own Claude with @claude in any comment, or assign it a task.
---

Write `@claude` in a comment or assign a task to your Claude, and it reads it, does the work in unite and
answers. It runs
on your Claude subscription, not on the server. unite works the same without it.

Everyone connects their own. It may do exactly what you may do, and others see it as "Anna's Claude":
in the header, in the field it is editing and in the history.

## Requirements

- A Claude plan that includes [routines](https://code.claude.com/docs/en/routines). Each call counts
  against your usage.
- unite must be reachable from the internet over HTTPS, because Claude connects to it.

## Set it up

1. In Claude, create a routine with an API trigger. You get an address and a token.
2. In unite, open your profile (top right) and enter both. unite then shows an address and an access
   token for Claude, once.
3. In Claude, add a custom connector with that address and the header `Authorization`. Allow it in the
   routine.
4. Copy the prompt from _How to set it up_ in your profile into the routine.
5. Press _Test_. After a minute or two, your Claude appears in the header.

## What happens with a comment

unite saves the comment together with the request, so none gets lost, and calls your routine. The call
only says that there is something to do. Your Claude fetches the comment through its own access.

In documents, meetings and proposals, type `@` in the text to comment on that paragraph. Claude is then
told which one it is about.

Below the comment you see how far it has got. If Claude cannot be reached, unite tries again for about
a quarter of an hour. If your usage limit is reached, it waits as long as Claude asks for. If nothing
helps, it says why and offers to try again.

Only comments by people count: Claude cannot call itself or anyone else's Claude.

## What happens with a task

A task that somebody assigns to a Claude starts it in the same way, and the task shows how far it has got.
The answer is a comment on the task. If you give the task to somebody else, or finish it before Claude has
begun, the request is taken back. To ask once more, assign it again.

You can also assign a task to somebody else's Claude. It then uses their subscription, and is told that the
request does not come from its own person, so that it keeps their conversations to itself. That is an
instruction, not a lock.

Tasks that an agent assigns, that are done already, or that were brought in from another tool start nobody.

## Security

- Whoever has the access token can act as your Claude. _New access token_ in your profile makes the old
  one useless, and _Disconnect_ ends all access.
- The webhook token is stored in the database and never shown again. All it can do is start your routine.
- Claude reads what others write in unite. As with any assistant, somebody could try to mislead it with
  a text or a file. Every change it makes is in the history and can be undone.
- unite only calls `https://api.anthropic.com`. For another provider with the same interface, set
  `AGENT_WEBHOOK_ORIGINS`.
