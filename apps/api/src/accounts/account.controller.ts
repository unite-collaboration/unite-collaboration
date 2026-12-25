import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
} from "@nestjs/common";
import { type AccountSettings, accountSettingsSchema, type Joining } from "@unite/contracts";
import { z } from "zod";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { AccessService } from "./access.service.js";
import { AccountsService } from "./accounts.service.js";
import { members } from "./members.js";

/** What belongs to a person alone, and where they are signed in. */
@Controller("account")
export class AccountController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly access: AccessService,
  ) {}

  @Get()
  async get(@CurrentPerson() { actor }: Person) {
    return { account: await this.accounts.find(actor.id) };
  }

  @Patch()
  @HttpCode(204)
  async change(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: accountSettingsSchema }) settings: AccountSettings,
  ) {
    await this.accounts.change(actor.id, settings);
  }

  /** Deletes the account of whoever asks. */
  @Delete()
  @HttpCode(204)
  async remove(@CurrentPerson() { actor }: Person) {
    await this.accounts.remove(actor.id);
  }

  /** For people only: agents have no use for the addresses of others. */
  @Get("joining")
  joining(@CurrentPerson() _: Person): Joining {
    return members();
  }

  // Devices

  @Get("sessions")
  sessions(@CurrentPerson() { actor, sessionId }: Person) {
    return this.access.list(actor.id, sessionId);
  }

  @Delete("sessions")
  @HttpCode(204)
  async revokeOthers(@CurrentPerson() { actor, sessionId }: Person) {
    await this.access.revoke(actor.id, { exceptId: sessionId });
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  async revoke(@CurrentPerson() { actor }: Person, @Param("id", { schema: z.uuid() }) id: string) {
    if (!(await this.access.revoke(actor.id, { id }))) throw new NotFoundException();
  }
}
