import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { FastifyInstance } from "fastify";

const compress = promisify(gzip);
/** Below this, it is not worth the effort. */
const MIN_LENGTH = 1_000;

/**
 * Sends JSON compressed. The first loading of a workspace is by far the largest answer. Files are
 * streams and stay as they are: most are compressed already, and browsers ask for parts of them.
 */
export function compressJson(server: FastifyInstance) {
  server.addHook("onSend", async (request, reply, payload) => {
    const type = String(reply.getHeader("content-type") ?? "");
    if (typeof payload !== "string" || !type.startsWith("application/json")) return payload;
    if (payload.length < MIN_LENGTH || reply.hasHeader("content-encoding")) return payload;
    reply.header("vary", "accept-encoding");
    if (!acceptsGzip(String(request.headers["accept-encoding"] ?? ""))) return payload;
    reply.header("content-encoding", "gzip");
    reply.removeHeader("content-length");
    return compress(payload);
  });
}

const acceptsGzip = (accepted: string) =>
  accepted.split(",").some((entry) => /^\s*gzip\s*(;\s*q=(1|0\.\d*[1-9]).*)?$/i.test(entry));
