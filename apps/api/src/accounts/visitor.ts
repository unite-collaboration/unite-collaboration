import type { FastifyRequest } from "fastify";
import { placeOf } from "./limiter.js";

/** Where a request comes from. */
export const visitorOf = (request: FastifyRequest) => ({
  place: placeOf(request.ip),
  userAgent: request.headers["user-agent"] ?? "",
});
