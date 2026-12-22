import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ActorsService } from "./actors.service.js";
import { CurrentActor, Public } from "./auth.guard.js";
import { FORGET_CACHE, SESSION_COOKIE } from "./credentials.js";

const signInSchema = z.object({ token: z.string().min(1).max(200) });
const ONE_YEAR = 60 * 60 * 24 * 365;

function cookie(request: FastifyRequest, value: string, maxAge: number) {
  const secure = request.protocol === "https" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

@Controller("session")
export class SessionController {
  constructor(private readonly actors: ActorsService) {}

  @Get()
  current(@CurrentActor() actor: Actor) {
    return actor;
  }

  @Public()
  @Post()
  @HttpCode(200)
  async signIn(
    @Body({ schema: signInSchema }) { token }: z.infer<typeof signInSchema>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const actor = await this.actors.findByToken(token);
    if (!actor) throw new UnauthorizedException();
    reply.header("set-cookie", cookie(request, token, ONE_YEAR));
    return actor;
  }

  @Public()
  @Delete()
  @HttpCode(204)
  signOut(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.headers(FORGET_CACHE).header("set-cookie", cookie(request, "", 0));
  }
}
