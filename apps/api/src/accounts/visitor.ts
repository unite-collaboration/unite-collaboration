import type { FastifyRequest } from "fastify";
import { readToken } from "../actors/credentials.js";
import type { Visitor } from "./accounts.service.js";
import { placeOf } from "./limiter.js";

export const visitorOf = (request: FastifyRequest): Visitor => ({
  place: placeOf(request.ip),
  userAgent: request.headers["user-agent"] ?? "",
  previous: readToken(request.headers),
});
