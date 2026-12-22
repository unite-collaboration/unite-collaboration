import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";
import type { Letter } from "./letters.js";

const TIMEOUT_MS = 15_000;

export class MailError extends Error {}

/** Sends emails through the SMTP server from the settings. Without one, unite works, but sends none. */
@Injectable()
export class MailService implements OnApplicationShutdown {
  private readonly transport: Transporter | undefined = connect(process.env.SMTP_URL);
  private readonly from = process.env.MAIL_FROM;
  private readonly sending = new Set<Promise<void>>();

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

  /** For news about something that has happened already, and for answers that must not take longer. */
  sendLater(work: () => Promise<void>) {
    const task = work()
      .catch((error) => {
        if (!(error instanceof MailError)) console.error("An email was not sent:", error);
      })
      .finally(() => this.sending.delete(task));
    this.sending.add(task);
  }

  async onApplicationShutdown() {
    await Promise.all(this.sending);
    this.transport?.close();
  }
}

function connect(address: string | undefined) {
  if (!address) return undefined;
  const url = new URL(address);
  // Emails contain links that open accounts. They only travel in the clear within the own network.
  const isInternal = /^(localhost|[\w-]+|127\.[\d.]+|\[::1\])$/.test(url.hostname);
  if (url.protocol === "smtp:" && !isInternal && !url.searchParams.has("requireTLS")) {
    url.searchParams.set("requireTLS", "true");
  }
  return createTransport({
    url: url.href,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}
