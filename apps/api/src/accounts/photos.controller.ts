import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Put,
  Res,
} from "@nestjs/common";
import { type Photo, photoSchema } from "@unite/contracts";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { PhotosService } from "./photos.service.js";

@Controller()
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  /** The address changes with the picture. Signing out clears what browsers keep, as with files. */
  @Get("actors/:id/photo")
  async get(@Param("id", { schema: z.uuid() }) id: string, @Res() reply: FastifyReply) {
    const image = await this.photos.find(id);
    if (!image) throw new NotFoundException();
    return reply
      .header("content-type", "image/webp")
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, max-age=604800")
      .send(image);
  }

  @Put("account/photo")
  @HttpCode(204)
  async choose(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: photoSchema }) { image }: Photo,
  ) {
    await this.photos.choose(actor.id, Buffer.from(image, "base64"));
  }

  @Delete("account/photo")
  @HttpCode(204)
  async forget(@CurrentPerson() { actor }: Person) {
    await this.photos.forget(actor.id);
  }
}
