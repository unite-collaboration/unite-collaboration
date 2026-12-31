---

title: Bring your own agent
description: Call your own Claude with @claude in any comment or message, or assign it a task.
---

Write `@claude` in a comment or a message, or assign a task to your Claude, and it reads it, does the work in unite and
answers. It runs
on your Claude subscription, not on the server. unite works the same without it.

This page is about Claude. With [ChatGPT, Gemini or Mistral](/docs/agents/other-providers/) it works alike, and you can give your agent [another
name](/docs/agents/other-providers/#its-name).

Everyone connects their own. It may do exactly what you may do, and others see it as "Anna's Claude":
at the top, in the field it is editing and in the history.

## Requirements

- For the webhook, a Claude plan that includes [scheduled tasks](https://code.claude.com/docs/en/routines), which used to be called routines. Each call counts
  against your usage.
- unite must be reachable from the internet over HTTPS, because Claude connects to it.

## Set it up

There are two connections, one for each direction. _Settings_, _Your agent_ leads you through them in three steps and has
everything you need to copy. A step that works gets a green check.

### MCP: your Claude works in unite

This is enough to work in unite from Claude or Claude Code, whenever you ask it to.

1. Open the [connectors](https://claude.ai/customize/connectors) of Claude, press _Add_ and then _Add custom connector_.
   With a Team or Enterprise plan, an owner of it does this once for everybody, in the settings of the organization.
2. Enter the address from unite, such as `https://unite.example.org/api/mcp`. Leave everything else empty.
3. Press _Connect_ at unite in the connectors. Claude sends you to unite, where you sign in and press _Allow_.

Everybody does the last step themselves, so that everybody has a Claude of their own, also with a Team plan.

For Claude Code, run this once, then enter `/mcp`, choose unite and sign in:

```bash
claude mcp add --transport http --scope user unite https://unite.example.org/api/mcp
```

The settings list every place you have allowed, and when it was last active. You can disconnect each by itself.

### Webhook: unite wakes your Claude

This is only needed for `@claude` and for tasks you assign to it. It needs the connector from above.

1. Open [claude.ai/code/routines](https://claude.ai/code/routines) and press _New task_.
2. Copy the prompt from the settings of unite into it.
3. Choose _API_ as the trigger. If Claude asks for a repository, choose any: it is not used.
4. In the advanced settings, unite has to be among the connectors.
5. Create the task. Enter its _Fire URL_ and its token in unite and press _Connect_. Claude shows the token only once.
6. Press _Test now_ in unite. After a minute or two, your Claude has come and the last step has its check. If it does not
   come within ten minutes, unite says so.

Without a webhook, a comment or a message with `@claude` says that nothing can wake your Claude.

### Large files

To send a file from where it works, Claude uploads it to unite directly. In a hosted environment, somebody has to allow the domain of unite
for that, such as `unite.example.org`, in the network settings of Claude. Without it, only files up to a few
megabytes can come along in the message.

## What happens with a comment

unite saves the comment together with the request, so none gets lost, and calls your scheduled task. The call
only says that there is something to do. Your Claude fetches the comment through its own access.

In documents, meetings and proposals, type `@` in the text to comment on that paragraph. Claude is then
told which one it is about.

In the text itself, `@claude` calls nobody. When you type it there, unite offers to turn what you write into a comment. On a phone, a field
for a comment is always at the bottom of a record.

Below the comment you see how far it has got. If Claude cannot be reached, unite tries again for about
a quarter of an hour. If your usage limit is reached, it waits as long as Claude asks for. If nothing
helps, it says why and offers to try again.

Only what people write counts: Claude cannot call itself or anyone else's Claude.

## In a conversation

Write `@claude` in a [message](/docs/using/conversations/), and your Claude replies to it there, for everybody who takes part. It is handed
that message and the one it replies to, and is told to leave the rest of the conversation alone unless you ask for it. So reply to the message it is
about. What it creates, such as a task, can be seen by everybody in unite, like any other task.

## What happens with a task

A task that you assign to your Claude starts it in the same way, and the task shows how far it has got.
The answer is a comment on the task. If you give the task to somebody else, or finish it before Claude has
begun, the request is taken back. To ask once more, assign it again.

A task can go to every person, but to no Claude except your own: it would use the subscription of its person,
and could tell what only they can see. Assign it to the person instead, who can hand it on to their Claude.

Tasks that an agent assigns, that are done already, or that were brought in from another tool start nobody.

## Security

- Nobody can connect without you: somebody who is signed in to unite has to press _Allow_, and Claude then works
  for that person only. Whoever cannot sign in to unite cannot connect a Claude either.
- Only programs of Claude and ChatGPT can ask, because unite accepts nobody who is not at `https://claude.ai` or `https://chatgpt.com`. To allow others that publish a
  [client ID metadata document](https://modelcontextprotocol.io/specification/draft/basic/authorization), set
  `AGENT_CLIENT_ORIGINS`.
- What Claude gets opens only MCP. It is valid for an hour and is then renewed. After 90 days without use, you have
  to allow it again. _Disconnect_ in the settings ends it at once, and so does taking away your access to unite.
- An access token from an earlier version still works until you disconnect it in the settings. Whoever has it can
  act as your Claude.
- The webhook token is stored in the database and never shown again. All it can do is start your scheduled task.
- Claude reads what others write in unite. As with any assistant, somebody could try to mislead it with
  a text or a file. Every change it makes is in the history and can be undone.
- unite only calls the four providers it knows. To allow fewer of them, or another address with the interface of Claude, set
  `AGENT_WEBHOOK_ORIGINS`.
