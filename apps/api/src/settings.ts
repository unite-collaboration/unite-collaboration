import { googleAddresses, googleClient } from "./accounts/google.service.js";
import { members } from "./accounts/members.js";
import { encryptionKeys } from "./encryption.js";
import { smtpAddress } from "./mail/smtp-address.js";
import { readOrigins } from "./origins.js";
import { isWithinNetwork, publicUrl } from "./public-url.js";

const MIN_PASSWORD_LENGTH = 12;

/**
 * Looks at the settings before anything starts. What can only be a mistake is refused, with what to do about it: rather
 * now than when somebody cannot sign in. What is dangerous but may be meant so, or worked until now, is said in the
 * log. Never repeats a secret.
 */
export function checkSettings(): string[] {
  const warnings: string[] = [];
  const address = publicUrl();
  googleClient();
  googleAddresses();
  members();
  const keys = encryptionKeys();

  if (address.protocol === "http:" && !isWithinNetwork(address)) {
    warnings.push(
      "PUBLIC_URL starts with http://, so everything travels in the clear, also what keeps people signed in. Put a proxy with HTTPS in front, and change it to https://",
    );
  }
  if (address.pathname !== "/" || address.search || address.hash) {
    warnings.push(
      `PUBLIC_URL can only be a domain. What comes after ${address.origin} is left out: unite cannot be in a folder`,
    );
  }

  const { S3_ENDPOINT: storage } = process.env;
  if (storage && !(URL.canParse(storage) && /^https?:$/.test(new URL(storage).protocol))) {
    // Everything but files works without it.
    warnings.push(
      "S3_ENDPOINT has to be an address such as https://example.org, so files do not work",
    );
  } else if (storage && /^http:/.test(storage) && !isWithinNetwork(new URL(storage))) {
    warnings.push(
      "S3_ENDPOINT starts with http://, so files travel in the clear. Change it to https://",
    );
  }

  const mail = smtpAddress();
  if (mail?.searchParams.get("requireTLS") === "false" && !isWithinNetwork(mail)) {
    warnings.push(
      "SMTP_URL contains requireTLS=false, so emails and the password may travel in the clear. Leave it out",
    );
  }

  for (const name of ["AGENT_WEBHOOK_ORIGINS", "AGENT_CLIENT_ORIGINS", "PUSH_ORIGINS"]) {
    const { origins, wrong } = readOrigins(process.env[name] ?? "");
    for (const entry of wrong) {
      warnings.push(
        `${name}: "${entry}" is no address such as https://example.org and is left out`,
      );
    }
    for (const origin of origins) {
      if (origin.startsWith("http:") && !isWithinNetwork(new URL(origin))) {
        warnings.push(`${name}: what goes to ${origin} travels in the clear. Use https://`);
      }
    }
  }

  if (process.env.NODE_ENV === "production" && !keys.length) {
    warnings.push(
      "ENCRYPTION_KEY is not set, so whoever gets a copy of the database can read the secrets in it, such as those for the webhooks of your members. Set it to what this prints, and keep a copy apart from your backups: openssl rand -hex 32",
    );
  }

  const password = databasePassword();
  if (process.env.NODE_ENV === "production" && password && password.length < MIN_PASSWORD_LENGTH) {
    warnings.push(
      "The password of the database is short. Choose a long one, for example from: openssl rand -hex 24. It has to be changed in the database as well",
    );
  }
  return warnings;
}

function databasePassword() {
  const { DATABASE_URL = "", PGPASSWORD } = process.env;
  return (URL.canParse(DATABASE_URL) && new URL(DATABASE_URL).password) || PGPASSWORD;
}
