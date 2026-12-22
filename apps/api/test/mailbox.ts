import type { AddressInfo } from "node:net";
import { SMTPServer } from "smtp-server";
import { eventually } from "./workspace.js";

export interface Mail {
  to: string[];
  subject: string;
  text: string;
}

/** A mail server that keeps everything. Start it before the workspace, which reads its address. */
export async function startMailbox() {
  const mails: Mail[] = [];
  let refusing = false;
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ["STARTTLS"],
    onRcptTo(_address, _session, done) {
      done(refusing ? new Error("The mailbox is full") : undefined);
    },
    onData(stream, session, done) {
      const chunks: Buffer[] = [];
      stream.on("data", (chunk: Buffer) => chunks.push(chunk));
      stream.on("end", () => {
        const to = session.envelope.rcptTo.map(({ address }) => address);
        mails.push({ to, ...parse(Buffer.concat(chunks).toString()) });
        done();
      });
    },
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.server.address() as AddressInfo;
  process.env.SMTP_URL = `smtp://127.0.0.1:${port}`;
  process.env.MAIL_FROM = "unite <unite@example.org>";
  process.env.PUBLIC_URL = "https://unite.example.org";

  const to = (address: string) => mails.filter((mail) => mail.to.includes(address));
  return {
    mails,
    to,
    refuse(isRefusing: boolean) {
      refusing = isRefusing;
    },
    clear() {
      mails.length = 0;
    },
    /** The secret in the newest link to a page. */
    async link(address: string, page: string) {
      const pattern = new RegExp(`https://unite\\.example\\.org/#/${page}/([\\w-]+)`);
      const find = () => to(address).findLast(({ text }) => pattern.test(text));
      await eventually(() => {
        if (!find()) throw new Error(`No link to ${page} for ${address}`);
      });
      return find()?.text.match(pattern)?.[1] as string;
    },
    async stop() {
      for (const name of ["SMTP_URL", "MAIL_FROM", "PUBLIC_URL"]) delete process.env[name];
      await new Promise<void>((done) => server.close(done));
    },
  };
}

function parse(source: string) {
  const end = source.indexOf("\r\n\r\n");
  const headers = source.slice(0, end).replace(/\r\n\s+/g, " ");
  const body = source.slice(end + 4);
  const encoding = headers.match(/^content-transfer-encoding: (.*)$/im)?.[1];
  const subject = headers.match(/^subject: (.*)$/im)?.[1] ?? "";
  return {
    subject: subject.replace(/=\?UTF-8\?Q\?(.*?)\?=\s*/gi, (_, text: string) =>
      fromQuoted(text.replaceAll("_", " ")),
    ),
    text:
      encoding === "base64"
        ? Buffer.from(body, "base64").toString()
        : encoding === "quoted-printable"
          ? fromQuoted(body)
          : body,
  };
}

const fromQuoted = (text: string) =>
  Buffer.from(
    text
      .replace(/=\r\n/g, "")
      .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))),
    "latin1",
  ).toString();
