import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ActorsService } from "./actors/actors.service.js";
import { AuthGuard } from "./actors/auth.guard.js";
import { SessionController } from "./actors/session.controller.js";
import { AgentsController } from "./agents/agents.controller.js";
import { AgentsService } from "./agents/agents.service.js";
import { DatabaseModule } from "./database/database.module.js";
import { DocumentsService } from "./documents/documents.service.js";
import { FilesController } from "./files/files.controller.js";
import { FilesService } from "./files/files.service.js";
import { StorageService } from "./files/storage.service.js";
import { HealthController } from "./health.controller.js";
import { LiveGateway } from "./live/live.gateway.js";
import { PresenceService } from "./live/presence.service.js";
import { McpController } from "./mcp/mcp.controller.js";
import { McpToolsService } from "./mcp/mcp-tools.service.js";
import { ModelService } from "./search/model.service.js";
import { SearchController } from "./search/search.controller.js";
import { SearchService } from "./search/search.service.js";
import { SearchIndexService } from "./search/search-index.service.js";
import { EntitiesService } from "./sync/entities.service.js";
import { SyncController } from "./sync/sync.controller.js";
import { SyncService } from "./sync/sync.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    SessionController,
    SyncController,
    FilesController,
    SearchController,
    AgentsController,
    McpController,
  ],
  providers: [
    ActorsService,
    SyncService,
    EntitiesService,
    DocumentsService,
    StorageService,
    FilesService,
    ModelService,
    SearchIndexService,
    SearchService,
    AgentsService,
    PresenceService,
    McpToolsService,
    LiveGateway,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule {}
