import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ActorsService } from "./actors/actors.service.js";
import { AuthGuard } from "./actors/auth.guard.js";
import { SessionController } from "./actors/session.controller.js";
import { DatabaseModule } from "./database/database.module.js";
import { DocumentsService } from "./documents/documents.service.js";
import { HealthController } from "./health.controller.js";
import { LiveGateway } from "./live/live.gateway.js";
import { PresenceService } from "./live/presence.service.js";
import { McpController } from "./mcp/mcp.controller.js";
import { McpToolsService } from "./mcp/mcp-tools.service.js";
import { EntitiesService } from "./sync/entities.service.js";
import { SyncController } from "./sync/sync.controller.js";
import { SyncService } from "./sync/sync.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController, SessionController, SyncController, McpController],
  providers: [
    ActorsService,
    SyncService,
    EntitiesService,
    DocumentsService,
    PresenceService,
    McpToolsService,
    LiveGateway,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule {}
