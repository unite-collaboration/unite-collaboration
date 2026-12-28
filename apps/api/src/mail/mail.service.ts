import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";
import { isWithinNetwork } from "../public-url.js";
import type { Letter } from "./letters.js";
import { smtpAddress } from "./smtp-address.js";

const TIMEOUT_MS = 15_000;

export class MailError extends Error {}

/** Sends emails through the SMTP server from the settings. Without one, unite works, but sends none. */
@Injectable()
export class MailService implements OnApplicationShutdown {
  private readonly transport: Transporter | undefined = connect(smtpAddress());
  private readonly from = process.env.MAIL_FROM;

  constructor() {
    if (this.transport && !this.from) throw new Error("MAIL_FROM is not set");
  }

  get enabled() {
    return this.transport !== undefined;
  }

  async send(to: string, { subject, text }: Letter): Promise<void> {
    if (!this.transport) throw new MailError("This server cannot send emails");
    try {
      // As an object, so that nothing in an address is ever taken for a second one.
      const recipient = { name: "", address: to };
      const headers = { "Auto-Submitted": "auto-generated" };
      await this.transport.sendMail({ from: this.from, to: recipient, subject, text, headers });
    } catch (error) {
      console.error("An email could not be sent:", error instanceof Error ? error.message : error);
      throw new MailError("The email could not be sent");
    }
  }

  onApplicationShutdown() {
    this.transport?.close();
  }
}

function connect(url: URL | undefined) {
  if (!url) return undefined;
  // Emails say what is going on in the workspace. They only travel in the clear within the own network.
  if (url.protocol === "smtp:" && !isWithinNetwork(url) && !url.searchParams.has("requireTLS")) {
    url.searchParams.set("requireTLS", "true");
  }
  return createTransport({
    url: url.href,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}
