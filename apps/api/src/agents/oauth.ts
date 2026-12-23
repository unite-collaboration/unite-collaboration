import { publicUrl } from "../public-url.js";

/** What Claude asks for when it wants to come in, and everything else about it that a standard decides. */
const RESOURCE_METADATA = "/.well-known/oauth-protected-resource/api/mcp";

const at = (path: string) => new URL(path, publicUrl()).href;
export const mcpAddress = () => at("/api/mcp");
export const issuer = () => publicUrl().origin;

/** RFC 9728: what an agent works with, and who lets it in. */
export const resourceMetadata = () => ({
  resource: mcpAddress(),
  resource_name: "unite",
  authorization_servers: [issuer()],
  bearer_methods_supported: ["header"],
});

/** RFC 8414. There is no registration: only the clients in `clients.ts` are known. */
export const serverMetadata = () => ({
  issuer: issuer(),
  authorization_endpoint: at("/api/oauth/authorize"),
  token_endpoint: at("/api/oauth/token"),
  revocation_endpoint: at("/api/oauth/revoke"),
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
});

export const challenge = (isInvalid: boolean) =>
  `Bearer ${isInvalid ? 'error="invalid_token", ' : ""}resource_metadata="${at(RESOURCE_METADATA)}"`;

/** Nobody gets a token here that is meant for another server. */
export const isForUs = (resource: string | undefined) =>
  resource === undefined || (URL.canParse(resource) && new URL(resource).href === mcpAddress());
