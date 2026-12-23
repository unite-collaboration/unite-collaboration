---

title: Bring your own Claude
description: Call your own Claude with @claude in any comment, or assign it a task.
---

Write `@claude` in a comment or assign a task to your Claude, and it reads it, does the work in unite and
answers. It runs
on your Claude subscription, not on the server. unite works the same without it.

Everyone connects their own. It may do exactly what you may do, and others see it as "Anna's Claude":
at the top, in the field it is editing and in the history.

## Requirements

- For the webhook, a Claude plan that includes [scheduled tasks](https://code.claude.com/docs/en/routines), which used to be called routines. Each call counts
  against your usage.
- unite must be reachable from the internet over HTTPS, because Claude connects to it.

## Set it up

There are two connections, one for each direction. _Settings_, _Your Claude_ has everything you need to copy.

### MCP: your Claude works in unite

This is enough to work in unite from Claude or Claude Code, whenever you ask it to.

1. Press _Create an access token_ in unite. It is shown only once.
2. Open the [connectors](https://claude.ai/customize/connectors) of Claude, press _Add_ and then _Add custom connector_.
   With a Team or Enterprise plan, only an owner of it can do that.
3. Enter the address from unite, and the request header `authorization` with `Bearer` and the token.

For Claude Code, run this once instead:

```bash
claude mcp add --transport http --scope user unite https://unite.example.org/api/mcp \
  --header "Authorization: Bearer <token>"
```

### Webhook: unite wakes your Claude

This is only needed for `@claude` and for tasks you assign to it. It needs the connector from above.

1. Open [claude.ai/code/routines](https://claude.ai/code/routines) and press _New task_.
2. Copy the prompt from the settings of unite into it.
3. Choose _API_ as the trigger. If Claude asks for a repository, choose any: it is not used.
4. In the advanced settings, unite has to be among the connectors.
5. Create the task. Enter its _Fire URL_ and its token in unite and press _Connect_. Claude shows the token only once.
6. Press _Test_ in unite. After a minute or two, your Claude appears at the top.

Without a webhook, a comment with `@claude` says that nothing can wake your Claude.

## What happens with a comment

unite saves the comment together with the request, so none gets lost, and calls your scheduled task. The call
only says that there is something to do. Your Claude fetches the comment through its own access.

In documents, meetings and proposals, type `@` in the text to comment on that paragraph. Claude is then
told which one it is about.

Below the comment you see how far it has got. If Claude cannot be reached, unite tries again for about
a quarter of an hour. If your usage limit is reached, it waits as long as Claude asks for. If nothing
helps, it says why and offers to try again.

Only comments by people count: Claude cannot call itself or anyone else's Claude.

## What happens with a task

A task that you assign to your Claude starts it in the same way, and the task shows how far it has got.
The answer is a comment on the task. If you give the task to somebody else, or finish it before Claude has
begun, the request is taken back. To ask once more, assign it again.

A task can go to every person, but to no Claude except your own: it would use the subscription of its person,
and could tell what only they can see. Assign it to the person instead, who can hand it on to their Claude.

Tasks that an agent assigns, that are done already, or that were brought in from another tool start nobody.

## Security

- Whoever has the access token can act as your Claude. _New access token_ in the settings makes the old
  one useless, and _Disconnect_ ends all access.
- The webhook token is stored in the database and never shown again. All it can do is start your scheduled task.
- Claude reads what others write in unite. As with any assistant, somebody could try to mislead it with
  a text or a file. Every change it makes is in the history and can be undone.
- unite only calls `https://api.anthropic.com`. For another provider with the same interface, set
  `AGENT_WEBHOOK_ORIGINS`.
