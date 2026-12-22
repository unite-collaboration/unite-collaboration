import { existsSync } from "node:fs";
import fastifyStatic from "@fastify/static";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { WsAdapter } from "@nestjs/platform-ws";
import { AppModule } from "./app.module.js";
import { compressJson } from "./compression.js";
import { databaseUrl, migrateDatabase } from "./database/database.js";

const MAX_BODY_BYTES = 25 * 1024 * 1024;
/** For what is still going on when the server stops. Docker waits ten seconds before it kills. */
const FAREWELL_MS = 5_000;

export async function createApp() {
  await migrateDatabase(databaseUrl());
  const adapter = new FastifyAdapter({ trustProxy: true, bodyLimit: MAX_BODY_BYTES });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
  // Files are streamed. Anything else is parsed and has to fit into the limit above.
  adapter
    .getInstance()
    .addContentTypeParser("application/octet-stream", (_request, content, done) =>
      done(null, content),
    );
  compressJson(adapter.getInstance());
  // Browsers open connections in advance and send nothing. Node would wait for them for a minute.
  adapter.getInstance().addHook("preClose", (done) => {
    setTimeout(() => adapter.getHttpServer().closeAllConnections(), FAREWELL_MS).unref();
    done();
  });
  app.setGlobalPrefix("api");
  app.useWebSocketAdapter(new WsAdapter(app));
  app.enableShutdownHooks();
  await serveWebClient(app, process.env.WEB_ROOT);
  return app;
}

/** In production one process serves everything. In development Vite serves the client. */
async function serveWebClient(app: NestFastifyApplication, root: string | undefined) {
  if (!root) return;
  if (!existsSync(root)) throw new Error(`WEB_ROOT does not exist: ${root}`);
  await app.register(fastifyStatic, {
    root,
    setHeaders: (reply, path) => {
      const immutable = path.includes("/assets/");
      reply.header("cache-control", immutable ? "public, max-age=31536000, immutable" : "no-cache");
    },
  });
}
