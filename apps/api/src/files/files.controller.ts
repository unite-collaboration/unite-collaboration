import { Readable } from "node:stream";
import {
  BadGatewayException,
  BadRequestException,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Put,
  Req,
  Res,
} from "@nestjs/common";
import { type Actor, hashSchema } from "@unite/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentActor, Public } from "../actors/auth.guard.js";
import { DownloadsService } from "./downloads.service.js";
import { FilesService, StorageError, UploadError } from "./files.service.js";
import type { StoredObject } from "./storage.service.js";
import { UploadsService } from "./uploads.service.js";

/** Types a browser may show. Anything else is downloaded: a web page could act as whoever opens it. */
const SHOWN =
  /^(image\/(png|jpeg|gif|webp|avif|svg\+xml)|application\/pdf|(audio|video)\/[\w.+-]+)$/;

@Controller()
export class FilesController {
  constructor(
    private readonly files: FilesService,
    private readonly uploads: UploadsService,
    private readonly downloads: DownloadsService,
  ) {}

  @Put("blobs/:hash")
  @HttpCode(204)
  async upload(
    @Param("hash", { schema: hashSchema }) hash: string,
    @Req() request: FastifyRequest,
  ) {
    if (!(request.body instanceof Readable)) {
      throw new BadRequestException("Send the content as application/octet-stream");
    }
    try {
      await this.files.upload(hash, request.body);
    } catch (error) {
      if (error instanceof UploadError) throw new BadRequestException(error.message);
      if (error instanceof StorageError) throw new BadGatewayException(error.message);
      throw error;
    }
  }

  /** For whoever was given an address by `create_upload`. The address is all it takes, and works once. */
  @Public()
  @Put("uploads/:secret")
  async uploadOnce(@Param("secret") secret: string, @Req() request: FastifyRequest) {
    if (!(request.body instanceof Readable)) {
      throw new BadRequestException("Send the content as application/octet-stream");
    }
    try {
      return await this.uploads.take(secret, request.body);
    } catch (error) {
      if (error instanceof UploadError) throw new BadRequestException(error.message);
      if (error instanceof StorageError) throw new BadGatewayException(error.message);
      throw error;
    }
  }

  /** How far an import is, for whoever sent it. */
  @Public()
  @Get("uploads/:secret")
  progress(@Param("secret") secret: string) {
    return this.uploads.progressOf(secret);
  }

  /** For whoever was given an address by `create_download`. It is never shown, only saved. */
  @Public()
  @Get("downloads/:secret")
  async download(@Param("secret") secret: string, @Res() reply: FastifyReply) {
    const { name, length, content } = await this.downloads.open(secret);
    if (length !== undefined) reply.header("content-length", length);
    return reply
      .header("content-type", "application/octet-stream")
      .header("content-disposition", `attachment; filename*=UTF-8''${encodeFileName(name)}`)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "no-store")
      .send(content);
  }

  @Get("files/:id/content")
  async content(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Headers("range") range: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    const found = await this.files.open(
      actor,
      id,
      /^bytes=\d*-\d*$/.test(range ?? "") ? range : undefined,
    );
    if (!found) throw new NotFoundException();
    const { name, mimeType } = found.file;
    const shown = SHOWN.test(mimeType);
    const place = shown ? "inline" : "attachment";
    return send(reply, found, shown ? mimeType : "application/octet-stream")
      .header("content-disposition", `${place}; filename*=UTF-8''${encodeFileName(name)}`)
      .header("accept-ranges", "bytes")
      .send(found.stream);
  }

  @Get("files/:id/preview")
  async preview(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Res() reply: FastifyReply,
  ) {
    const found = await this.files.openPreview(actor, id);
    if (!found) throw new NotFoundException();
    return send(reply, found, "image/webp").send(found.stream);
  }
}

/** The content behind an id never changes, so browsers may keep it. */
function send(reply: FastifyReply, { length, range }: StoredObject, type: string) {
  reply
    .header("content-type", type)
    .header("x-content-type-options", "nosniff")
    .header("cache-control", "private, max-age=86400");
  // Chrome's PDF viewer does not work in a sandbox. PDFs cannot run scripts in our name anyway.
  if (type !== "application/pdf") {
    reply.header(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
  }
  if (length !== undefined) reply.header("content-length", length);
  if (range) reply.code(206).header("content-range", range);
  return reply;
}

const encodeFileName = (name: string) =>
  encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
