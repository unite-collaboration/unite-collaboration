import { readOrigins } from "../origins.js";

/** Webhooks may only go here: otherwise members could make the server call into its own network. */
const allowedOrigins = () =>
  readOrigins(process.env.AGENT_WEBHOOK_ORIGINS ?? "https://api.anthropic.com").origins;

const TIMEOUT_MS = 30_000;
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

export function isAllowedWebhook(url: string) {
  return URL.canParse(url) && allowedOrigins().includes(new URL(url).origin);
}

/**
 * Starts the agent. The text only says that there is something to do: the content stays here, and the
 * agent fetches it with its own access.
 */
export async function callWebhook(
  { webhookUrl, webhookToken }: { webhookUrl: string; webhookToken: string },
  text: string,
): Promise<Outcome> {
  if (!isAllowedWebhook(webhookUrl)) {
    return { result: "refused", problem: "This address is not allowed on this server" };
  }
  let response: Response;
  try {
    response = await fetch(webhookUrl, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        authorization: `Bearer ${webhookToken}`,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ text }),
    });
  } catch {
    return { result: "unreachable", problem: "Claude could not be reached" };
  }
  if (response.ok) {
    const answer = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const url = answer?.claude_code_session_url;
    const safe = typeof url === "string" && url.startsWith("https://");
    return { result: "started", sessionUrl: safe ? url : null };
  }
  await response.body?.cancel();
  const { status } = response;
  if (status === 429) {
    const asked = Number(response.headers.get("retry-after"));
    const retryAfterSeconds = Math.min(asked > 0 ? asked : DEFAULT_WAIT_SECONDS, MAX_WAIT_SECONDS);
    return { result: "busy", problem: "The usage limit is reached for now", retryAfterSeconds };
  }
  if (status >= 500 || status === 408) {
    return { result: "unreachable", problem: `Claude is having problems (${status})` };
  }
  const reasons: Record<number, string> = {
    401: "The token of the webhook is not valid",
    403: "The token may not start this routine",
    404: "The routine does not exist",
  };
  return {
    result: "refused",
    problem: reasons[status] ?? `The webhook refused the call (${status})`,
  };
}
