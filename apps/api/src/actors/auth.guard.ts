import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Actor, Refusal } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { type Access, AccessService } from "../accounts/access.service.js";
import { GrantsService } from "../agents/grants.service.js";
import { challenge } from "../agents/oauth.js";
import { FORGET_CACHE, isFromElsewhere, readToken } from "./credentials.js";

type AuthenticatedRequest = FastifyRequest & { access?: Access };

const SAFE = ["GET", "HEAD", "OPTIONS"];
const PUBLIC = "public";
export const Public = () => SetMetadata(PUBLIC, true);
const FOR_AGENTS = "for-agents";
/** Also takes what a person allowed their agent, which is good for nothing else. */
export const ForAgents = () => SetMetadata(FOR_AGENTS, true);

export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext) => {
  return accessOf(context).actor;
});

/** A person, with the device they are signed in on. Agents have no account to manage. */
export interface Person {
  actor: Actor;
  sessionId: string;
}
export const CurrentPerson = createParamDecorator((_: unknown, context): Person => {
  const { actor, sessionId } = accessOf(context);
  if (actor.kind !== "human" || !sessionId) throw new ForbiddenException("Only for people");
  return { actor, sessionId };
});

function accessOf(context: ExecutionContext) {
  const { access } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!access) throw new Error("This route is public, so nobody is signed in");
  return access;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly access: AccessService,
    private readonly grants: GrantsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    // The live gateway authenticates once, when the connection opens.
    if (context.getType() !== "http") return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!SAFE.includes(request.method) && isFromElsewhere(request.headers)) {
      throw new ForbiddenException("This request comes from another website");
    }
    if (this.reflector.getAllAndOverride(PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const token = readToken(request.headers);
    const isForAgents = this.reflector.getAllAndOverride<boolean>(FOR_AGENTS, [
      context.getHandler(),
      context.getClass(),
    ]);
    const access =
      token &&
      ((await this.access.find(token)) ??
        (isForAgents ? await this.grants.find(token) : undefined));
    if (!access) {
      // Tells Claude where its person can let it in.
      if (isForAgents) {
        context
          .switchToHttp()
          .getResponse<FastifyReply>()
          .header("www-authenticate", challenge(token !== undefined));
      }
      if (!token || !(await this.access.hasEnded(token))) throw new UnauthorizedException();
      context.switchToHttp().getResponse<FastifyReply>().headers(FORGET_CACHE);
      throw new UnauthorizedException({ accessEnded: true } satisfies Refusal);
    }
    request.access = access;
    return true;
  }
}
