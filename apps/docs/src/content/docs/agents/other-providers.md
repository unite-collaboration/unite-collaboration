---

title: ChatGPT, Gemini and Mistral
description: Bring an agent of another provider, and give it a name of its own.
---

What `@claude` does, an agent of another provider can do as well. Everyone chooses for themselves under _Settings_, _Your agent_, and has one at a
time. All of them answer in the same way, see [Bring your own agent](/docs/agents/claude/).

|         | What you need                                                                                    | What it costs                                 |
| ------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Claude  | A plan with [scheduled tasks](https://code.claude.com/docs/en/routines)                          | Counts against your plan                      |
| ChatGPT | A workspace with [workspace agents](https://developers.openai.com/workspace-agents/trigger-runs) | Credits of the workspace                      |
| Gemini  | An API key of [Google AI Studio](https://aistudio.google.com/api-keys)                           | Billed to the key, not part of a subscription |
| Mistral | An API key of [Mistral](https://console.mistral.ai/api-keys)                                     | Billed to the key, not part of a subscription |

unite has to be reachable from the internet over HTTPS for each of them.

## Its name

An agent is called like its provider at first: `@claude`, `@chatgpt`, `@gemini` or `@mistral`. Under _Settings_, _Your agent_ you can give it any other
name in one word, such as `@chatty`. From then on, only that name calls it. The others see it as "Anna's Chatty". It cannot have the name of somebody who
is in the workspace.

If you change the provider, a name you have chosen stays.

## ChatGPT

As with Claude, there are two connections.

1. **Let ChatGPT into unite.** Add an app of your own in the settings of ChatGPT, with the address from unite, such as
   `https://unite.example.org/api/mcp`, and OAuth. Press _Connect_ there and _Allow_ in unite.
2. **Let unite wake ChatGPT.** Make a workspace agent with unite among its apps and with the prompt from the settings of unite. Add an API trigger, and
   enter its address and an access token in unite.

An administrator of the workspace may have to allow apps, agents and tokens first. Without a workspace that has them, the first step alone is enough to
work in unite from ChatGPT.

## Gemini and Mistral

Create an API key, enter it in unite and press _Test now_. There is nothing to set up at the provider.

- Gemini works with an [agent of Google](https://aistudio.google.com/docs/antigravity-agent), which is a preview and may change.
- With Mistral, unite makes a private connector for each call and removes it afterwards. The key has to be allowed to do that.
- Both only work when you call them, give them a task or start an automation. They cannot come into unite by themselves.

If a key has no credit left, a provider may only notice after it has started. unite then says after ten minutes that nobody has come.

:::caution
These two cannot ask you for access, so unite sends it along with each call: it is valid for two hours, opens only MCP, and lets the provider read and change
whatever you can, your private conversations included. It ends at once when you disconnect the agent.
:::

The API key is stored in the database and never shown again. Use one that is only for unite, with a limit on what it may spend.
