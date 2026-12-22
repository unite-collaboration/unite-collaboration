import { createHash, randomBytes } from "node:crypto";

/** Secrets are random and long, so a fast hash is enough to protect them at rest. */
export const hashSecret = (secret: string) => createHash("sha256").update(secret).digest("hex");

export const newSecret = (prefix = "") => `${prefix}${randomBytes(32).toString("base64url")}`;
