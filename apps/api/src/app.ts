import { existsSync } from "node:fs";
import fastifyStatic from "@fastify/static";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { WsAdapter } from "@nestjs/platform-ws";
import { AccountsService } from "./accounts/accounts.service.js";
import { AppModule } from "./app.module.js";
import { compressJson } from "./compression.js";
import { connect, databaseUrl, migrateDatabase } from "./database/database.js";
import { encryptSecrets } from "./encryption.js";
import { ignoreLargeBodiesOfStrangers, protectAnswers } from "./protection.js";
import { checkSettings } from "./settings.js";

const MAX_BODY_BYTES = 25 * 1024 * 1024;
/** On the live connection, devices say only what they look at. */
const MAX_LIVE_BYTES = 64 * 1024;
/** For what is still going on when the server stops. Docker waits ten seconds before it kills. */
const FAREWELL_MS = 5_000;

/**
 * How many proxies are in front. Only what they say about where a request comes from counts: anybody can
 * claim to be somewhere else, and would never reach a limit.
 */
function trustedProxies() {
  const count = Number(process.env.TRUSTED_PROXIES || 1);
  if (!Number.isInteger(count) || count < 0) throw new Error("TRUSTED_PROXIES has to be a number");
  return (_address: string, hop: number) => hop < count;
}

async function prepareSecrets() {
  const db = connect(databaseUrl());
  try {
    await encryptSecrets(db);
  } finally {
    await db.$client.end();
  }
}

export async function createApp() {
  for (const warning of checkSettings()) console.warn(`Look at your settings: ${warning}.`);
  await migrateDatabase(databaseUrl());
  await prepareSecrets();
  const adapter = new FastifyAdapter({ trustProxy: trustedProxies(), bodyLimit: MAX_BODY_BYTES });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
  // Files are streamed. Anything else is parsed and has to fit into the limit above.
  adapter
    .getInstance()
    .addContentTypeParser("application/octet-stream", (_request, content, done) =>
      done(null, content),
    );
  ignoreLargeBodiesOfStrangers(app);
  protectAnswers(app);
  compressJson(adapter.getInstance());
  // Browsers open connections in advance and send nothing. Node would wait for them for a minute.
  adapter.getInstance().addHook("preClose", (done) => {
    setTimeout(() => adapter.getHttpServer().closeAllConnections(), FAREWELL_MS).unref();
    done();
  });
  // Where Claude looks for how to sign in is decided by a standard.
  app.setGlobalPrefix("api", { exclude: [".well-known/{*path}"] });
  app.useWebSocketAdapter(new WsAdapter(app, { maxPayload: MAX_LIVE_BYTES }));
  app.enableShutdownHooks();
  await serveWebClient(app, process.env.WEB_ROOT);
  await app.get(AccountsService).endFormerMembers();
  return app;
}

/**
 * What the app may load. Everything in the workspace is on the device, so a script from anywhere else
 * must never run in it. Styles are written into the page by the editor. Documents can show pictures and
 * films from other addresses, but only once somebody asks for one, see `outside-media.tsx`. `vite.offline.config.ts` in the client says the same for its page in one file.
 */
const CONTENT_POLICY = Object.entries({
  "default-src": "'self'",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' blob: data: https:",
  "media-src": "'self' blob: https:",
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'self'",
  "frame-ancestors": "'none'",
})
  .map(([what, where]) => `${what} ${where}`)
  .join("; ");

/** In production one process serves everything. In development Vite serves the client. */
async function serveWebClient(app: NestFastifyApplication, root: string | undefined) {
  if (!root) return;
  if (!existsSync(root)) throw new Error(`WEB_ROOT does not exist: ${root}`);
  await app.register(fastifyStatic, {
    root,
    // Leaves everything that is no file to the pages below.
    wildcard: false,
    setHeaders: (reply, path) => {
      const immutable = path.includes("/assets/");
      reply.header("content-security-policy", CONTENT_POLICY);
      reply.header("x-content-type-options", "nosniff");
      reply.header("cache-control", immutable ? "public, max-age=31536000, immutable" : "no-cache");
    },
  });
  // Every page of the app is the same file, which reads the address itself.
  // `/assets` is one of them, next to the files in the folder of that name, which all have an ending.
  const isPage = (url: string) => !/^\/(api|\.well-known)(\/|$)|\.\w+$/.test(url);
  const server = app.getHttpAdapter().getInstance();
  server.get("/*", (request, reply) =>
    isPage(request.url.split("?")[0] ?? "") ? reply.sendFile("index.html") : reply.callNotFound(),
  );
}
