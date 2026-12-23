import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  Post,
  Redirect,
  Req,
} from "@nestjs/common";
import {
  type AgentAnswer,
  type AgentQuestion,
  agentAnswerSchema,
  agentConsentPage,
  agentQuestionSchema,
} from "@unite/contracts";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentPerson, type Person, Public } from "../actors/auth.guard.js";
import { pageUrl } from "../public-url.js";
import { GrantsService } from "./grants.service.js";
import { isForUs, resourceMetadata, serverMetadata } from "./oauth.js";

/** The names of what can go wrong come from the standard, and so does this form of the answer. */
const refusal = (error: string) => new HttpException({ error }, 400);

const secret = z.string().min(1).max(1_000);
const common = { client_id: z.string().min(1).max(2_000), resource: z.string().optional() };
const tokenSchema = z.discriminatedUnion("grant_type", [
  z.object({
    ...common,
    grant_type: z.literal("authorization_code"),
    code: secret,
    code_verifier: secret,
    redirect_uri: z.string().optional(),
  }),
  z.object({ ...common, grant_type: z.literal("refresh_token"), refresh_token: secret }),
]);
const revokeSchema = z.object({ token: secret });

/** Lets Claude in, if a person agrees. */
@Controller("oauth")
export class OAuthController {
  constructor(private readonly grants: GrantsService) {}

  /**
   * Claude sends the browser here. It goes on to a page of the app, because the cookie of the session does
   * not come along from another website.
   */
  @Public()
  @Get("authorize")
  @Header("cache-control", "no-store")
  @Redirect()
  authorize(@Req() request: FastifyRequest) {
    const query = new URLSearchParams(request.url.split("?").slice(1).join("?"));
    return { url: `${pageUrl(agentConsentPage)}?${query}`, statusCode: 302 };
  }

  @Post("question")
  @HttpCode(200)
  describe(
    @CurrentPerson() _person: Person,
    @Body({ schema: agentQuestionSchema }) { query }: AgentQuestion,
  ) {
    return this.grants.describe(query);
  }

  @Post("answer")
  @HttpCode(200)
  @Header("cache-control", "no-store")
  async answer(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: agentAnswerSchema }) answer: AgentAnswer,
  ) {
    return { url: await this.grants.answer(actor.id, answer) };
  }

  @Public()
  @Post("token")
  @HttpCode(200)
  @Header("cache-control", "no-store")
  async token(@Body() body: unknown) {
    const type = (body as { grant_type?: unknown } | undefined)?.grant_type;
    if (type && type !== "authorization_code" && type !== "refresh_token") {
      throw refusal("unsupported_grant_type");
    }
    const { data: input } = tokenSchema.safeParse(body);
    if (!input) throw refusal("invalid_request");
    if (!isForUs(input.resource)) throw refusal("invalid_target");
    const tokens =
      input.grant_type === "refresh_token"
        ? await this.grants.refresh(input.refresh_token, input.client_id)
        : await this.grants.exchange({
            code: input.code,
            verifier: input.code_verifier,
            clientId: input.client_id,
            redirectUri: input.redirect_uri,
          });
    if (!tokens) throw refusal("invalid_grant");
    return tokens;
  }

  /** Also answers like this if there was nothing to give back. */
  @Public()
  @Post("revoke")
  @HttpCode(200)
  async revoke(@Body() body: unknown) {
    const { data } = revokeSchema.safeParse(body);
    if (!data) throw refusal("invalid_request");
    await this.grants.giveBack(data.token);
    return {};
  }
}

/** Where Claude looks for how to come in. */
@Public()
@Controller(".well-known")
export class MetadataController {
  @Get(["oauth-protected-resource", "oauth-protected-resource/api/mcp"])
  resource() {
    return resourceMetadata();
  }

  @Get("oauth-authorization-server")
  server() {
    return serverMetadata();
  }
}
