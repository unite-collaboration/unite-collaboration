import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { type InboxReply, inboxReplySchema } from "@unite/contracts";
import { z } from "zod";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { InboxService } from "./inbox.service.js";

/** For the buttons of a notification: the service worker and the app use them while no page is open. */
@Controller("inbox/:id")
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Post("done")
  @HttpCode(204)
  async finish(@CurrentPerson() { actor }: Person, @Param("id", { schema: z.uuid() }) id: string) {
    await this.inbox.finish(actor.id, id);
  }

  @Post("reply")
  @HttpCode(204)
  async reply(
    @CurrentPerson() { actor }: Person,
    @Param("id", { schema: z.uuid() }) id: string,
    @Body({ schema: inboxReplySchema }) { text }: InboxReply,
  ) {
    await this.inbox.reply(actor.id, id, text);
  }
}
