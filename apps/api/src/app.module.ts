import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { AccessService } from "./accounts/access.service.js";
import { AccountController } from "./accounts/account.controller.js";
import { AccountsService } from "./accounts/accounts.service.js";
import { Limiter } from "./accounts/limiter.js";
import { PhotosController } from "./accounts/photos.controller.js";
import { PhotosService } from "./accounts/photos.service.js";
import { SessionController } from "./accounts/session.controller.js";
import { SignInService } from "./accounts/sign-in.service.js";
import { ActorsService } from "./actors/actors.service.js";
import { AuthGuard } from "./actors/auth.guard.js";
import { AgentsController } from "./agents/agents.controller.js";
import { AgentsService } from "./agents/agents.service.js";
import { GrantsService } from "./agents/grants.service.js";
import { MetadataController, OAuthController } from "./agents/oauth.controller.js";
import { AssetsController } from "./assets/assets.controller.js";
import { AssetsService } from "./assets/assets.service.js";
import { BuiltInService } from "./assets/built-in.service.js";
import { ContextService } from "./assets/context.service.js";
import { DrawingService } from "./assets/drawing.service.js";
import { PrintedService } from "./assets/printed.service.js";
import { ReleasesService } from "./assets/releases.service.js";
import { AutomationsService } from "./automations/automations.service.js";
import { RunDetailsService } from "./automations/run-details.service.js";
import { DatabaseModule } from "./database/database.module.js";
import { DocumentsService } from "./documents/documents.service.js";
import { FormerNotesService } from "./documents/former-notes.service.js";
import { MarkdownService } from "./documents/markdown.service.js";
import { DownloadsService } from "./files/downloads.service.js";
import { FilesController } from "./files/files.controller.js";
import { FilesService } from "./files/files.service.js";
import { StorageService } from "./files/storage.service.js";
import { UploadsService } from "./files/uploads.service.js";
import { HealthController } from "./health.controller.js";
import { InvoicesController } from "./invoices/invoices.controller.js";
import { InvoicesService } from "./invoices/invoices.service.js";
import { PagesService } from "./invoices/pages.service.js";
import { ProposalsService } from "./invoices/proposals.service.js";
import { LiveGateway } from "./live/live.gateway.js";
import { PresenceService } from "./live/presence.service.js";
import { MailService } from "./mail/mail.service.js";
import { AssetToolsService } from "./mcp/asset-tools.service.js";
import { ImportFileService } from "./mcp/import-file.service.js";
import { ImportToolsService } from "./mcp/import-tools.service.js";
import { McpController } from "./mcp/mcp.controller.js";
import { McpToolsService } from "./mcp/mcp-tools.service.js";
import { RecordWriter } from "./mcp/record-writer.service.js";
import { TranscriptToolsService } from "./mcp/transcript-tools.service.js";
import { AlertsService } from "./notifications/alerts.service.js";
import { InboxController } from "./notifications/inbox.controller.js";
import { InboxService } from "./notifications/inbox.service.js";
import { PushController } from "./push/push.controller.js";
import { PushService } from "./push/push.service.js";
import { ModelService } from "./search/model.service.js";
import { SearchController } from "./search/search.controller.js";
import { SearchService } from "./search/search.service.js";
import { SearchIndexService } from "./search/search-index.service.js";
import { EntitiesService } from "./sync/entities.service.js";
import { SyncController } from "./sync/sync.controller.js";
import { SyncService } from "./sync/sync.service.js";
import { VoicesController } from "./voices/voices.controller.js";
import { VoicesService } from "./voices/voices.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    SessionController,
    AccountController,
    PhotosController,
    PushController,
    VoicesController,
    InboxController,
    SyncController,
    FilesController,
    InvoicesController,
    AssetsController,
    SearchController,
    AgentsController,
    OAuthController,
    MetadataController,
    McpController,
  ],
  providers: [
    ActorsService,
    AccessService,
    SignInService,
    AccountsService,
    PhotosService,
    Limiter,
    MailService,
    PushService,
    VoicesService,
    AlertsService,
    InboxService,
    SyncService,
    EntitiesService,
    DocumentsService,
    MarkdownService,
    FormerNotesService,
    StorageService,
    FilesService,
    DrawingService,
    PrintedService,
    ContextService,
    ReleasesService,
    AssetsService,
    BuiltInService,
    InvoicesService,
    ProposalsService,
    PagesService,
    UploadsService,
    DownloadsService,
    ModelService,
    SearchIndexService,
    SearchService,
    AgentsService,
    AutomationsService,
    RunDetailsService,
    GrantsService,
    PresenceService,
    RecordWriter,
    ImportToolsService,
    ImportFileService,
    TranscriptToolsService,
    AssetToolsService,
    McpToolsService,
    LiveGateway,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule {}
