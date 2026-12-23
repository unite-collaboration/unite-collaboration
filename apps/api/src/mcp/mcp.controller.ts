import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { All, Controller, Req, Res } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { CurrentActor, ForAgents } from "../actors/auth.guard.js";
import { McpToolsService } from "./mcp-tools.service.js";

@ForAgents()
@Controller("mcp")
export class McpController {
  constructor(private readonly tools: McpToolsService) {}

  /** Stateless: every request brings its token, so a restart does not disconnect any agent. */
  @All()
  async handle(
    @CurrentActor() actor: Actor,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const server = await this.tools.serverFor(actor);
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
    reply.hijack();
    reply.raw.on("close", () => void server.close());
    // The SDK's class does not satisfy its own interface under exactOptionalPropertyTypes.
    await server.connect(transport as Parameters<typeof server.connect>[0]);
    await transport.handleRequest(request.raw, reply.raw, request.body);
  }
}
