import { Readable } from "node:stream";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  type Actor,
  type AssetConfig,
  hashSchema,
  type LibraryEntry,
  type PdfPages,
} from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { PagesService } from "../invoices/pages.service.js";
import { AssetsService, UnfitError } from "./assets.service.js";
import { RefusedError } from "./drawing.service.js";
import { LibraryService } from "./library.service.js";
import { ReleasesService, readZip } from "./releases.service.js";

const kinds = z.enum(["template", "design_system"]);
const languages = z.enum(["de", "en"]).default("en");
const optionalId = z.uuid().optional();
const startBody = z.strictObject({ aboutId: z.uuid().nullable() });
/** A name of a design system and one of a template. */
const libraryName = z.string().regex(/^[a-z0-9-]{1,60}$/);

/** Whoever has made a template or an asset hears what is wrong with it. */
async function answer<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (!(error instanceof RefusedError)) throw error;
    throw new UnprocessableEntityException({
      message: error.message,
      ...(error instanceof UnfitError && { problems: error.problems }),
    });
  }
}

@Controller()
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly releases: ReleasesService,
    private readonly library: LibraryService,
    private readonly drawing: PagesService,
  ) {}

  /** Takes the files of a template or a design system as a ZIP, and makes a new release of it. */
  @Post("releases")
  async publish(
    @CurrentActor() actor: Actor,
    @Query("kind", { schema: kinds }) kind: z.infer<typeof kinds>,
    @Query("entityId", { schema: optionalId }) entityId: string | undefined,
    @Query("designSystemId", { schema: optionalId }) designSystemId: string | undefined,
    @Req() request: FastifyRequest,
  ) {
    if (!(request.body instanceof Readable))
      throw new BadRequestException("Send the ZIP as application/octet-stream");
    const zip = await answer(readZip(request.body));
    return answer(this.releases.publish(actor, kind, zip, { entityId, designSystemId }));
  }

  @Get("releases/:hash")
  @Header("cache-control", "private, max-age=86400")
  async release(@Param("hash", { schema: hashSchema }) hash: string) {
    return found(await this.releases.manifestOf(hash));
  }

  /** The files as they were uploaded. */
  @Get("releases/:hash/source")
  async source(@Param("hash", { schema: hashSchema }) hash: string, @Res() reply: FastifyReply) {
    const { source, kind } = found(await this.releases.source(hash));
    const name = `${kind === "template" ? "template" : "design-system"}-${hash.slice(0, 8)}.zip`;
    return reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="${name}"`)
      .header("x-content-type-options", "nosniff")
      .send(source);
  }

  @Get("releases/:hash/preview")
  async preview(@Param("hash", { schema: hashSchema }) hash: string, @Res() reply: FastifyReply) {
    return picture(reply, found(await this.releases.preview(hash)));
  }

  /** What it looks like with its example, or for a design system, everything it has. */
  @Get("releases/:hash/pages")
  async pages(
    @Param("hash", { schema: hashSchema }) hash: string,
    @Query("language", { schema: languages }) language: "de" | "en",
  ): Promise<PdfPages> {
    const pdf = found(await answer(this.releases.sample(hash, language)));
    return { name: `${hash.slice(0, 8)}.pdf`, pages: await this.drawing.draw(pdf) };
  }

  /** With `download`, browsers save it. Not while there is something to put right. */
  @Get("assets/:id/pdf")
  async pdf(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Query("download") download: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    const { name, content, problems } = found(await answer(this.assets.draw(actor, id)));
    if (!content || problems.length) return answer(Promise.reject(new UnfitError(problems)));
    const place = download === undefined ? "inline" : "attachment";
    return reply
      .header("content-type", "application/pdf")
      .header("content-disposition", `${place}; filename*=UTF-8''${encodeURIComponent(name)}`)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, no-cache")
      .send(content);
  }

  @Get("assets/:id/pages")
  async assetPages(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
  ): Promise<PdfPages> {
    const { name, content, problems } = found(await answer(this.assets.draw(actor, id)));
    const pages = content ? await this.drawing.draw(content) : [];
    return { name, pages, ...(problems.length > 0 && { problems }) };
  }

  /** Its first page, for a card. */
  @Get("assets/:id/preview")
  async assetPreview(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { content } = found(await answer(this.assets.draw(actor, id)));
    return picture(reply, await this.drawing.first(found(content)));
  }

  /** Keeps its PDF as it is now. */
  @Post("assets/:id/final")
  @HttpCode(204)
  async finalize(@CurrentActor() actor: Actor, @Param("id", { schema: z.uuid() }) id: string) {
    await answer(this.assets.finalize(actor, id));
  }

  /** What a new asset starts with. */
  @Post("templates/:id/start")
  @HttpCode(200)
  async start(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Body({ schema: startBody }) { aboutId }: z.infer<typeof startBody>,
  ): Promise<AssetConfig> {
    return answer(this.assets.start(actor, id, aboutId));
  }

  @Get("library")
  all(): Promise<LibraryEntry[]> {
    return this.library.list();
  }

  @Get("library/:design/:name/preview")
  async libraryPreview(
    @Param("design", { schema: libraryName }) design: string,
    @Param("name", { schema: libraryName }) name: string,
    @Res() reply: FastifyReply,
  ) {
    return picture(reply, found(await this.library.preview(`${design}/${name}`)));
  }

  @Post("library/:design/:name")
  take(
    @CurrentActor() actor: Actor,
    @Param("design", { schema: libraryName }) design: string,
    @Param("name", { schema: libraryName }) name: string,
  ) {
    return answer(this.library.take(actor, `${design}/${name}`));
  }
}

function found<T>(value: T | undefined): T {
  if (value === undefined) throw new NotFoundException();
  return value;
}
/** Its address changes when it does, see `previewOf` in the app. */
const picture = (reply: FastifyReply, content: Buffer) =>
  reply
    .header("content-type", "image/webp")
    .header("x-content-type-options", "nosniff")
    .header("cache-control", "private, max-age=86400")
    .send(content);
