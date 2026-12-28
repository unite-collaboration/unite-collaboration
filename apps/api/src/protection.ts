import { Readable } from "node:stream";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import type { FastifyRequest } from "fastify";
import { AccessService } from "./accounts/access.service.js";
import { readToken } from "./actors/credentials.js";
import { GrantsService } from "./agents/grants.service.js";

/** Enough for everything somebody can send before they are signed in. */
const MAX_STRANGER_BYTES = 64 * 1024;

/**
 * Only whoever may come in can send a lot. Bodies are read before the guard is asked, so anybody could fill
 * the memory of the server otherwise. The guard then answers as always, so that a device learns why.
 */
export function ignoreLargeBodiesOfStrangers(app: NestFastifyApplication) {
  const [access, grants] = [app.get(AccessService), app.get(GrantsService)];
  const server = app.getHttpAdapter().getInstance();
  server.addHook("preParsing", async (request, _reply, payload) => {
    if (!isLarge(request)) return payload;
    const token = readToken(request.headers);
    if (token && ((await access.find(token)) ?? (await grants.find(token)))) return payload;
    const { "content-length": said } = request.headers;
    const body = said ? undefined : await readLittle(payload as Readable);
    const instead = body ?? Buffer.from("{}");
    const receivedEncodedLength = Number(said ?? instead.length);
    return Object.assign(Readable.from([instead]), { receivedEncodedLength });
  });
}

/** Some proxies do not say how long a request is, however short. Undefined if it is too long for a stranger. */
async function readLittle(payload: Readable) {
  const parts: Buffer[] = [];
  let length = 0;
  // The connection stays open for the answer.
  for await (const part of payload.iterator({ destroyOnReturn: false })) {
    length += part.length;
    if (length > MAX_STRANGER_BYTES) return undefined;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** Files are streams: they never are in memory as a whole. */
function isLarge({ headers }: FastifyRequest) {
  if (headers["content-type"]?.startsWith("application/octet-stream")) return false;
  // Then it does not say how long it is.
  if (headers["transfer-encoding"]) return true;
  return Number(headers["content-length"] ?? 0) > MAX_STRANGER_BYTES;
}

/**
 * What every answer of the API says, unless its route knows better: it is for whoever asked, is what it says it
 * is, and belongs into no other page. The pages of the app have their own, see `app.ts`.
 */
export function protectAnswers(app: NestFastifyApplication) {
  const server = app.getHttpAdapter().getInstance();
  server.addHook("onSend", async (request, reply, payload) => {
    const defaults: Record<string, string> = {
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
    };
    if (/^\/(api|\.well-known)(\/|$)/.test(request.url)) {
      defaults["cache-control"] = "no-store";
      defaults["cross-origin-resource-policy"] = "same-origin";
      // The viewer for PDFs in browsers does not work with one.
      if (reply.getHeader("content-type") !== "application/pdf") {
        defaults["content-security-policy"] = "default-src 'none'; frame-ancestors 'none'";
      }
    }
    for (const [name, value] of Object.entries(defaults)) {
      if (!reply.hasHeader(name)) reply.header(name, value);
    }
    return payload;
  });
}
