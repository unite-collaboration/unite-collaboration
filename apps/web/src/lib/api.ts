import { t, translate } from "./i18n";

/** A request that needs the server. What belongs to the workspace goes through the sync client instead. */
export async function request<T = void>(method: string, path: string, body?: object): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    ...(body && {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => {
    throw new Error(t("The server cannot be reached right now."));
  });
  if (response.status === 204) return undefined as T;
  const answer = (await response.json().catch(() => ({}))) as { message?: string };
  if (!response.ok) throw new Error(translate(answer.message ?? "That did not work."));
  return answer as T;
}
