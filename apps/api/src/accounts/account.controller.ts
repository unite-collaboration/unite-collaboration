import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import {
  type AccountSettings,
  accountSettingsSchema,
  addPasskeySchema,
  changeEmailSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  linkSchema,
  proveSchema,
  resetSchema,
} from "@unite/contracts";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentPerson, type Person, Public } from "../actors/auth.guard.js";
import { AccessService } from "./access.service.js";
import { AccountsService } from "./accounts.service.js";
import { visitorOf } from "./visitor.js";

/** How a person signs in, and where they are signed in. */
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

  // Passkeys

  /** What the browser needs for a `Proof`. */
  @Post("proof")
  @HttpCode(200)
  askForProof(@CurrentPerson() { actor }: Person) {
    return this.accounts.askForProof(actor.id);
  }

  @Post("passkeys/ask")
  @HttpCode(200)
  askForNewPasskey(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: proveSchema }) { proof }: z.infer<typeof proveSchema>,
  ) {
    return this.accounts.askForNewPasskey(actor.id, proof);
  }

  @Post("passkeys")
  @HttpCode(204)
  async addPasskey(
    @CurrentPerson() { actor, sessionId }: Person,
    @Body({ schema: addPasskeySchema }) { passkey }: z.infer<typeof addPasskeySchema>,
    @Req() request: FastifyRequest,
  ) {
    await this.accounts.addPasskey(actor.id, sessionId, passkey, visitorOf(request).userAgent);
  }

  @Post("passkeys/:id/remove")
  @HttpCode(204)
  async removePasskey(
    @CurrentPerson() { actor }: Person,
    @Param("id", { schema: z.uuid() }) id: string,
    @Body({ schema: proveSchema }) { proof }: z.infer<typeof proveSchema>,
  ) {
    await this.accounts.removePasskey(actor.id, id, proof);
  }

  // Password

  @Post("password")
  @HttpCode(204)
  async askForPassword(
    @CurrentPerson() { actor, sessionId }: Person,
    @Body({ schema: changePasswordSchema }) input: z.infer<typeof changePasswordSchema>,
  ) {
    await this.accounts.askForPassword(actor.id, sessionId, input);
  }

  @Public()
  @Post("password/confirm")
  @HttpCode(204)
  async confirmPassword(
    @Body({ schema: linkSchema }) { token }: z.infer<typeof linkSchema>,
    @Req() request: FastifyRequest,
  ) {
    await this.accounts.confirmPasswordChange(token, visitorOf(request).place);
  }

  @Public()
  @Post("password/forgot")
  @HttpCode(204)
  forgotPassword(
    @Body({ schema: forgotPasswordSchema }) { email }: z.infer<typeof forgotPasswordSchema>,
    @Req() request: FastifyRequest,
  ) {
    this.accounts.askForReset(email, visitorOf(request).place);
  }

  @Public()
  @Post("password/reset")
  @HttpCode(204)
  async resetPassword(
    @Body({ schema: resetSchema }) { token, ...wayIn }: z.infer<typeof resetSchema>,
    @Req() request: FastifyRequest,
  ) {
    await this.accounts.reset(token, wayIn, visitorOf(request));
  }

  @Public()
  @Post("password/reset/passkey")
  @HttpCode(200)
  askForResetPasskey(
    @Body({ schema: linkSchema }) { token }: z.infer<typeof linkSchema>,
    @Req() request: FastifyRequest,
  ) {
    return this.accounts.askForResetPasskey(token, visitorOf(request).place);
  }

  @Post("password/remove")
  @HttpCode(204)
  async removePassword(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: proveSchema }) { proof }: z.infer<typeof proveSchema>,
  ) {
    await this.accounts.removePassword(actor.id, proof);
  }

  // Email address

  @Post("email")
  @HttpCode(204)
  async askForEmail(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: changeEmailSchema }) input: z.infer<typeof changeEmailSchema>,
  ) {
    await this.accounts.askForEmail(actor.id, input);
  }

  @Delete("email")
  @HttpCode(204)
  async cancelEmail(@CurrentPerson() { actor }: Person) {
    await this.accounts.cancelEmail(actor.id);
  }

  @Public()
  @Post("email/confirm")
  @HttpCode(204)
  async confirmEmail(
    @Body({ schema: linkSchema }) { token }: z.infer<typeof linkSchema>,
    @Req() request: FastifyRequest,
  ) {
    await this.accounts.confirmEmailChange(token, visitorOf(request).place);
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
