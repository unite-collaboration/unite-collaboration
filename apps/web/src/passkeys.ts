import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import type { Actor, NewPasskey, Proof, UsedPasskey } from "@unite/contracts";
import { request } from "./api";
import { remember } from "./session";

type Making = Parameters<typeof startRegistration>[0]["optionsJSON"];
type Using = Parameters<typeof startAuthentication>[0]["optionsJSON"];

/** They belong to a domain, so a server that is reached by its number cannot have any. */
export const passkeysWork = () =>
  browserSupportsWebAuthn() && !/^[\d.]+$|:/.test(location.hostname);

const problems: Record<string, string> = {
  NotAllowedError: "That was cancelled, or it took too long. Try again.",
  AbortError: "That was cancelled. Try again.",
  InvalidStateError: "There is a passkey for you on this device already.",
  SecurityError: "Passkeys only work at the address this server is set up for.",
};

async function explained<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const { name, cause } = error as Error & { cause?: Error };
    throw new Error(
      problems[cause?.name ?? name] ?? problems[name] ?? "This device cannot use a passkey here.",
    );
  }
}

const make = (optionsJSON: Making) =>
  explained(startRegistration({ optionsJSON })) as Promise<NewPasskey>;
const use = (optionsJSON: Using) =>
  explained(startAuthentication({ optionsJSON })) as Promise<UsedPasskey>;

export const passkeyApi = {
  signIn: async () => {
    const passkey = await use(await request<Using>("POST", "session/passkey/ask"));
    return remember(await request<Actor>("POST", "session/passkey", { passkey }));
  },
  forInvitation: async (token: string, name: string) =>
    make(await request<Making>("POST", "invitations/passkey", { token, name })),
  forReset: async (token: string) =>
    make(await request<Making>("POST", "account/password/reset/passkey", { token })),
  prove: async (): Promise<Proof> => ({
    passkey: await use(await request<Using>("POST", "account/proof")),
  }),
  /** Making one is a step of its own: some browsers want a click for each time they ask. */
  prepare: (proof: Proof) => request<Making>("POST", "account/passkeys/ask", { proof }),
  add: async (prepared: Making) =>
    request("POST", "account/passkeys", { passkey: await make(prepared) }),
  remove: (id: string, proof: Proof) => request("POST", `account/passkeys/${id}/remove`, { proof }),
};
export type PreparedPasskey = Making;
