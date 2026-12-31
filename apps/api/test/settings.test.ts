import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { webhookOf } from "../src/agents/webhook.js";
import { MailService } from "../src/mail/mail.service.js";
import { checkSettings } from "../src/settings.js";
import "./workspace.js";

beforeEach(() => {
  vi.stubEnv("PUBLIC_URL", "https://unite.example.org");
  vi.stubEnv("SMTP_URL", undefined);
});
afterEach(() => vi.unstubAllEnvs());

const refusalOf = (name: string, value: string) => {
  vi.stubEnv(name, value);
  try {
    checkSettings();
    return "";
  } catch (error) {
    return String(error);
  } finally {
    vi.unstubAllEnvs();
  }
};
const warningsWith = (name: string, value: string) => {
  vi.stubEnv(name, value);
  return checkSettings().join("\n");
};

it("has nothing to say about settings as they should be", () => {
  expect(checkSettings()).toEqual([]);
  expect(warningsWith("PUBLIC_URL", "http://localhost:3000")).toBe("");
  expect(warningsWith("S3_ENDPOINT", "http://garage:3900")).toBe("");
  expect(warningsWith("SMTP_URL", "smtp://user:secret@mail.example.org:587")).toBe("");
});

it("refuses what can only be a mistake, and says what to do", () => {
  expect(refusalOf("PUBLIC_URL", "unite.example.org")).toContain("such as https://");
  expect(refusalOf("PUBLIC_URL", "ftp://unite.example.org")).toContain("PUBLIC_URL");
  // Otherwise everybody who signs in could read it in the address.
  expect(refusalOf("GOOGLE_CLIENT_ID", "GOCSPX-abc")).toContain("mixed up");
  expect(refusalOf("ENCRYPTION_KEY", "short")).toContain("openssl rand -hex 32");
  expect(refusalOf("MEMBERS", "gmail.com")).toContain("everybody");
});

it("never repeats a password in the log", () => {
  const wrong = "smtp://user:pass word/#@mail.example.org:x";
  const refusal = refusalOf("SMTP_URL", wrong);
  expect(refusal).toContain("SMTP_URL has to look like");
  expect(refusal).not.toContain("pass word");
  vi.stubEnv("SMTP_URL", wrong);
  try {
    new MailService();
    expect.unreachable();
  } catch (error) {
    expect(JSON.stringify(Object.assign({}, error))).not.toContain("pass word");
  }
});

it("warns of what is dangerous, but may be meant so", () => {
  expect(warningsWith("PUBLIC_URL", "http://unite.example.org")).toContain("in the clear");
  expect(warningsWith("PUBLIC_URL", "https://example.org/unite")).toContain("left out");
  expect(warningsWith("S3_ENDPOINT", "http://s3.example.org")).toContain("S3_ENDPOINT");
  expect(warningsWith("S3_ENDPOINT", "fsn1.example.org")).toContain("files do not work");
  const relaxed = "smtp://user:secret@mail.example.org?requireTLS=false";
  expect(warningsWith("SMTP_URL", relaxed)).toContain("requireTLS");
  vi.stubEnv("NODE_ENV", "production");
  expect(warningsWith("DATABASE_URL", "postgresql://unite:unite@postgres/unite")).toContain(
    "short",
  );
  expect(warningsWith("ENCRYPTION_KEY", "")).toContain("ENCRYPTION_KEY is not set");
  expect(warningsWith("ENCRYPTION_KEY", "k".repeat(64))).not.toContain("ENCRYPTION_KEY");
  const long = `postgresql://unite:${"a".repeat(48)}@postgres/unite`;
  expect(warningsWith("DATABASE_URL", long)).not.toContain("short");
});

it("understands origins the way people write them", () => {
  const written = " https://agents.example.org/ , agents.example.org";
  expect(warningsWith("AGENT_WEBHOOK_ORIGINS", written)).toContain('"agents.example.org" is no');
  expect(webhookOf("claude", "https://agents.example.org/routines/1")).toHaveProperty("url");
  expect(webhookOf("claude", "https://example.org/routines/1")).toHaveProperty("problem");
  expect(webhookOf("claude", "nonsense")).toHaveProperty("problem");
});
