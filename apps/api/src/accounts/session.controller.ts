import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Query,
  Redirect,
  Req,
  Res,
} from "@nestjs/common";
import { type Actor, appScheme, type SignInProblem, signInPages } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentActor, Public } from "../actors/auth.guard.js";
import { FORGET_CACHE, readCookie, readToken, SESSION_COOKIE } from "../actors/credentials.js";
import { pageUrl, publicUrl } from "../public-url.js";
import { AccessService } from "./access.service.js";
import { AccountsService } from "./accounts.service.js";
import {
  GoogleService,
  isFromApp,
  type Question,
  questionSchema,
  SignInError,
} from "./google.service.js";
import { Limiter } from "./limiter.js";
import { hashSecret } from "./secrets.js";
import { visitorOf } from "./visitor.js";

const ONE_YEAR = 60 * 60 * 24 * 365;
const TEN_MINUTES = 60 * 10;

function cookie(
  request: FastifyRequest,
  value: string,
  maxAge: number,
  what = `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict`,
) {
  const isSecure = request.protocol === "https" || publicUrl().protocol === "https:";
  return `${what}; Max-Age=${maxAge}${isSecure ? "; Secure" : ""}`;
}

const QUESTION_COOKIE = "unite_google";
/** `Lax`, because the browser comes back from another website. The session itself stays `Strict`. */
const questionCookie = (request: FastifyRequest, question?: Question) => {
  const value = question ? Buffer.from(JSON.stringify(question)).toString("base64url") : "";
  const what = `${QUESTION_COOKIE}=${value}; Path=/api/session/google; HttpOnly; SameSite=Lax`;
  return cookie(request, value, question ? TEN_MINUTES : 0, what);
};

function readQuestion(request: FastifyRequest): Question {
  try {
    const value = readCookie(request.headers, QUESTION_COOKIE) ?? "";
    return questionSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString()));
  } catch {
    throw new SignInError("expired");
  }
}

const inApp = z.literal("true").optional().catch(undefined);
const startSchema = z.object({ allow: z.literal("true").optional(), app: inApp });
const callbackSchema = z.object({
  state: z.string().optional().catch(undefined),
  code: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
  /** Set by the app once it has the answer. */
  app: inApp,
});
type Answer = z.infer<typeof callbackSchema>;

/** Gives the answer of Google to the app that asked. The browser of the system cannot do anything with it. */
function handOver({ state = "", code, error }: Answer) {
  const answer = new URLSearchParams({ state, ...(code && { code }), ...(error && { error }) });
  return `${appScheme}://google?${answer}`;
}

/** Everything that gives a device its cookie, or takes it away. */
@Controller("session")
export class SessionController {
  constructor(
    private readonly access: AccessService,
    private readonly accounts: AccountsService,
    private readonly google: GoogleService,
    private readonly limiter: Limiter,
  ) {}

  @Get()
  current(@CurrentActor() actor: Actor) {
    return actor;
  }

  /** Leads to Google. With `allow`, whoever is signed in is asked again what unite may do. */
  @Public()
  @Get("google")
  @Redirect()
  async start(
    @Query({ schema: startSchema }) { allow, app }: z.infer<typeof startSchema>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("cache-control", "no-store");
    const token = readCookie(request.headers, SESSION_COOKIE);
    const signedIn = allow && token ? await this.access.find(token) : undefined;
    const actorId = signedIn?.actor.kind === "human" ? signedIn.actor.id : undefined;
    const { url, question } = this.google.ask(
      {
        insisted: actorId !== undefined,
        forApp: app !== undefined,
        ...(actorId && { actorId }),
        ...(token && { previousHash: hashSecret(token) }),
      },
      actorId && (await this.accounts.find(actorId))?.email,
    );
    reply.header("set-cookie", questionCookie(request, question));
    return { url, statusCode: 302 };
  }

  /** Where Google sends the browser back to. Always leads on to a page that says how it went. */
  @Public()
  @Get("google/callback")
  @Redirect()
  async finish(
    @Query({ schema: callbackSchema }) answer: Answer,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("cache-control", "no-store");
    if (!answer.app && isFromApp(answer.state)) return { url: handOver(answer), statusCode: 302 };
    try {
      const { url, cookies } = await this.signIn(answer, request);
      reply.header("set-cookie", cookies);
      return { url, statusCode: 302 };
    } catch (error) {
      reply.header("set-cookie", questionCookie(request));
      return { url: pageUrl(signInPages.failed, problemOf(error)), statusCode: 302 };
    }
  }

  private async signIn({ state, code, error }: Answer, request: FastifyRequest) {
    const { place, userAgent } = visitorOf(request);
    this.limiter.take("signInFrom", place);
    const question = readQuestion(request);
    if (state !== question.state) throw new SignInError("expired");
    if (error === "access_denied") throw new SignInError("cancelled");
    if (!code) throw new Error(`Google sent nobody back: ${error?.slice(0, 100)}`);
    const person = await this.google.exchange(code, question);
    const { token, lasts } = await this.accounts.signIn(person, question, userAgent);
    this.limiter.giveBack("signInFrom", place);
    const session = cookie(request, token, ONE_YEAR);
    if (lasts || question.insisted) {
      return { url: pageUrl(signInPages.done), cookies: [session, questionCookie(request)] };
    }
    // They agreed once before, and Google gives lasting access only when they do so again.
    const again = this.google.ask(
      { insisted: true, forApp: isFromApp(state), previousHash: hashSecret(token) },
      person.email,
    );
    return { url: again.url, cookies: [session, questionCookie(request, again.question)] };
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

function problemOf(error: unknown): SignInProblem {
  if (error instanceof SignInError) return error.problem;
  if (error instanceof HttpException && error.getStatus() === 429) return "too-many";
  console.error("Signing in did not work:", error instanceof Error ? error.message : error);
  return "unavailable";
}
