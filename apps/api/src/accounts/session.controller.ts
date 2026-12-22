import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import {
  type AcceptInvitation,
  type Actor,
  acceptInvitationSchema,
  passkeySignInSchema,
  type SignIn,
  signInSchema,
} from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import { CurrentActor, Public } from "../actors/auth.guard.js";
import { FORGET_CACHE, readToken, SESSION_COOKIE } from "../actors/credentials.js";
import { publicUrl } from "../public-url.js";
import { AccessService } from "./access.service.js";
import { AccountsService } from "./accounts.service.js";
import { InvitationsService } from "./invitations.service.js";
import { visitorOf } from "./visitor.js";

const ONE_YEAR = 60 * 60 * 24 * 365;

function cookie(request: FastifyRequest, value: string, maxAge: number) {
  const isSecure = request.protocol === "https" || publicUrl().protocol === "https:";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isSecure ? "; Secure" : ""}`;
}

/** Everything that gives a device its cookie, or takes it away. */
@Controller("session")
export class SessionController {
  constructor(
    private readonly access: AccessService,
    private readonly accounts: AccountsService,
    private readonly invitations: InvitationsService,
  ) {}

  @Get()
  current(@CurrentActor() actor: Actor) {
    return actor;
  }

  @Public()
  @Post()
  @HttpCode(200)
  async signIn(
    @Body({ schema: signInSchema }) input: SignIn,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { actor, token } = await this.accounts.signIn(input, visitorOf(request));
    reply.header("set-cookie", cookie(request, token, ONE_YEAR));
    return actor;
  }

  /** What the browser needs to ask for a passkey. */
  @Public()
  @Post("passkey/ask")
  @HttpCode(200)
  askForPasskey(@Req() request: FastifyRequest) {
    return this.accounts.askForPasskey(visitorOf(request).place);
  }

  @Public()
  @Post("passkey")
  @HttpCode(200)
  async signInWithPasskey(
    @Body({ schema: passkeySignInSchema }) input: z.infer<typeof passkeySignInSchema>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { actor, token } = await this.accounts.signInWithPasskey(
      input.passkey,
      visitorOf(request),
    );
    reply.header("set-cookie", cookie(request, token, ONE_YEAR));
    return actor;
  }

  /** Joining is signing in for the first time. */
  @Public()
  @Post("invited")
  @HttpCode(200)
  async join(
    @Body({ schema: acceptInvitationSchema }) input: AcceptInvitation,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { actor, token } = await this.invitations.accept(input, visitorOf(request));
    reply.header("set-cookie", cookie(request, token, ONE_YEAR));
    return actor;
  }

  @Public()
  @Delete()
  @HttpCode(204)
  async signOut(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const token = readToken(request.headers);
    if (token) await this.access.close(token);
    reply.headers(FORGET_CACHE).header("set-cookie", cookie(request, "", 0));
  }
}
