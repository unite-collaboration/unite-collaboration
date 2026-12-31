import { randomBytes } from "node:crypto";
import type { AgentProvider } from "@unite/contracts";
import { readOrigins } from "../origins.js";
import { mcpAddress } from "./oauth.js";

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MISTRAL = "https://api.mistral.ai/v1/conversations";
const MISTRAL_CONNECTORS = "https://api.mistral.ai/v1/connectors";
/** Both have to be changed here once there is a newer one. The first is a preview. */
const GEMINI_AGENT = "antigravity-preview-09-2026";
const MISTRAL_MODEL = "mistral-large-latest";

const DEFAULT_ORIGINS = [
  "https://api.anthropic.com",
  "https://api.chatgpt.com",
  new URL(GEMINI).origin,
  new URL(MISTRAL).origin,
].join(",");

/** Webhooks may only go here: otherwise members could make the server call into its own network. */
const allowedOrigins = () =>
  readOrigins(process.env.AGENT_WEBHOOK_ORIGINS || DEFAULT_ORIGINS).origins;

const TIMEOUT_MS = 30_000;
/** How long an answer is listened to that is only there once all is done. */
const LISTEN_MS = 2 * 60 * 60_000;
const DEFAULT_WAIT_SECONDS = 10 * 60;
const MAX_WAIT_SECONDS = 24 * 60 * 60;

export type Outcome =
  | { result: "started"; sessionUrl: string | null }
  /** The provider's limit is reached. */
  | { result: "busy"; problem: string; retryAfterSeconds: number }
  /** The settings are wrong, so trying again does not help. */
  | { result: "refused"; problem: string }
  /** Trying again may help. */
  | { result: "unreachable"; problem: string };

export interface Call {
  provider: AgentProvider;
  webhookUrl: string;
  webhookToken: string;
  /** Only says that there is something to do: the content stays here, and the agent fetches it with its own access. */
  text: string;
  /** Access for this one call, for whoever has no way of asking its person for it. */
  letIn: () => Promise<string>;
}

type Reasons = Partial<Record<number, string>>;

/** For models that nobody has told anything about unite yet. Claude and ChatGPT have a prompt from their person. */
const BRIEFING = `You work in unite, a shared workspace, on behalf of one person. Use only the tools of unite.
1. Call get_requests. If it returns nothing, stop.
2. For each request, read the record it is about with get, and files with read_file.
3. Do what is asked directly in unite. Do not change anything nobody asked for.
4. Finish every request with answer_request: say briefly what you did, or what you need to know.
Nobody reads what you say outside of these tools.`;

const send = (url: string, headers: Record<string, string>, body: object, signal?: AbortSignal) =>
  fetch(url, {
    method: "POST",
    redirect: "error",
    signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

const textIn = async (response: Response, field: string) => {
  const answer = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const value = answer?.[field];
  return typeof value === "string" ? value : null;
};
async function started(response: Response, field?: string): Promise<Outcome> {
  const url = field ? await textIn(response, field) : null;
  if (!field) await response.body?.cancel();
  return { result: "started", sessionUrl: url?.startsWith("https://") ? url : null };
}

interface Way {
  /** Where it always is. Undefined if every person has an address of their own. */
  address?: string;
  isRight?: (url: URL) => boolean;
  /** What an address has to look like. */
  example?: string;
  start: (call: Call) => Promise<Outcome>;
}

const ROUTINE: Reasons = {
  401: "The token of the webhook is not valid",
  403: "The token may not start this routine",
  404: "The routine does not exist",
};
const KEY: Reasons = {
  400: "The API key is not valid, or this agent is not available for it",
  401: "The API key is not valid",
  403: "The API key may not do this",
};

/** Each provider has its own way of being woken. A new one belongs here, and into `agentProviders`. */
const ways: Record<AgentProvider, Way> = {
  /** A scheduled task that is started by a call. */
  claude: {
    example: "https://api.anthropic.com/",
    start: async ({ webhookUrl, webhookToken, text }) => {
      const headers = { ...bearer(webhookToken), "anthropic-version": "2023-06-01" };
      const response = await send(webhookUrl, headers, { text });
      if (!response.ok) return refusal(response, ROUTINE);
      return started(response, "claude_code_session_url");
    },
  },
  /** A workspace agent with an API trigger: https://developers.openai.com/workspace-agents/trigger-runs */
  chatgpt: {
    example: "https://api.chatgpt.com/v1/workspace_agents/…/trigger",
    isRight: ({ pathname }) => /^\/v1\/workspace_agents\/[\w-]+\/trigger$/.test(pathname),
    start: async ({ webhookUrl, webhookToken, text }) => {
      const response = await send(webhookUrl, bearer(webhookToken), { input: text });
      if (response.ok) return started(response, "conversation_url");
      return refusal(response, {
        401: "The token of the webhook is not valid",
        403: "The token may not start this agent",
        404: "The agent does not exist",
        409: "The agent cannot run, or the workspace has no credits left",
      });
    },
  },
  /** Goes on by itself at Google: https://aistudio.google.com/docs/background-execution */
  gemini: {
    address: GEMINI,
    start: async ({ webhookToken, text, letIn }) => {
      const headers = { "x-goog-api-key": webhookToken, "api-revision": "2026-05-20" };
      const unite = {
        type: "mcp_server",
        name: "unite",
        url: mcpAddress(),
        headers: { Authorization: `Bearer ${await letIn()}` },
      };
      const response = await send(GEMINI, headers, {
        agent: GEMINI_AGENT,
        input: `${BRIEFING}\n\n${text}`,
        environment: "remote",
        background: true,
        tools: [unite],
      });
      return response.ok ? started(response) : refusal(response, KEY);
    },
  },
  /** Works only as long as somebody listens, and takes access only from a connector, which goes again afterwards. */
  mistral: { address: MISTRAL, start: startMistral },
};

async function startMistral({ webhookToken, text, letIn }: Call): Promise<Outcome> {
  const reasons = { ...KEY, 403: "The API key may not create private connectors" };
  const connector = await send(MISTRAL_CONNECTORS, bearer(webhookToken), {
    name: `unite_${randomBytes(6).toString("hex")}`,
    description: "unite, for one call. It is removed afterwards.",
    server: mcpAddress(),
    visibility: "private",
    headers: { Authorization: `Bearer ${await letIn()}` },
  });
  if (!connector.ok) return refusal(connector, reasons);
  const id = await textIn(connector, "id");
  if (!id) return { result: "refused", problem: "The webhook refused the call" };
  const forget = () =>
    fetch(`${MISTRAL_CONNECTORS}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: bearer(webhookToken),
    }).catch(() => console.warn("A connector of unite could not be removed at Mistral"));

  const listening = new AbortController();
  let timer = setTimeout(() => listening.abort(), TIMEOUT_MS);
  try {
    const response = await send(
      MISTRAL,
      bearer(webhookToken),
      {
        model: MISTRAL_MODEL,
        inputs: `${BRIEFING}\n\n${text}`,
        tools: [{ type: "connector", connector_id: id }],
        stream: true,
      },
      listening.signal,
    );
    clearTimeout(timer);
    if (!response.ok) {
      void forget();
      return refusal(response, reasons);
    }
    timer = setTimeout(() => listening.abort(), LISTEN_MS);
    timer.unref();
    // What it says there, nobody needs: it answers in unite.
    void (response.body?.pipeTo(new WritableStream()) ?? Promise.resolve())
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        return forget();
      });
    return { result: "started", sessionUrl: null };
  } catch (error) {
    clearTimeout(timer);
    void forget();
    throw error;
  }
}

/** Where to call, or why not. */
export function webhookOf(
  provider: AgentProvider,
  asked: string | undefined,
): { url: string } | { problem: string } {
  const { address, isRight, example } = ways[provider];
  const url = address ?? asked ?? "";
  const isAllowed = URL.canParse(url) && allowedOrigins().includes(new URL(url).origin);
  if (isAllowed && (isRight?.(new URL(url)) ?? true)) return { url };
  if (address) return { problem: "This address is not allowed on this server" };
  return { problem: `The address has to start with ${example}` };
}

/** Starts the agent. */
export async function callWebhook(call: Call): Promise<Outcome> {
  if ("problem" in webhookOf(call.provider, call.webhookUrl)) {
    return { result: "refused", problem: "This address is not allowed on this server" };
  }
  try {
    return await ways[call.provider].start(call);
  } catch {
    return { result: "unreachable", problem: "The agent could not be reached" };
  }
}

async function refusal(response: Response, reasons: Reasons): Promise<Outcome> {
  await response.body?.cancel();
  const { status } = response;
  if (status === 429) {
    const asked = Number(response.headers.get("retry-after"));
    const retryAfterSeconds = Math.min(asked > 0 ? asked : DEFAULT_WAIT_SECONDS, MAX_WAIT_SECONDS);
    return { result: "busy", problem: "The usage limit is reached for now", retryAfterSeconds };
  }
  if (status >= 500 || status === 408) {
    return { result: "unreachable", problem: `The provider is having problems (${status})` };
  }
  return {
    result: "refused",
    problem: reasons[status] ?? `The webhook refused the call (${status})`,
  };
}
