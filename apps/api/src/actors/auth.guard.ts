import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Actor, Refusal } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ActorsService } from "./actors.service.js";
import { FORGET_CACHE, readToken } from "./credentials.js";

type AuthenticatedRequest = FastifyRequest & { actor?: Actor };

const PUBLIC = "public";
export const Public = () => SetMetadata(PUBLIC, true);

export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { actor } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!actor) throw new Error("CurrentActor used on a public route");
  return actor;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly actors: ActorsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    // The live gateway authenticates once, when the connection opens.
    if (context.getType() !== "http") return true;
    if (this.reflector.getAllAndOverride(PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readToken(request.headers);
    const actor = token && (await this.actors.findByToken(token));
    if (!actor) {
      if (!token || !(await this.actors.hasEnded(token))) throw new UnauthorizedException();
      context.switchToHttp().getResponse<FastifyReply>().headers(FORGET_CACHE);
      throw new UnauthorizedException({ accessEnded: true } satisfies Refusal);
    }
    request.actor = actor;
    return true;
  }
}
