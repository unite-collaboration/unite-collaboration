import { gunzipSync, gzipSync } from "node:zlib";

export type Kind = "template" | "design_system";
export interface Asset {
  type: "image" | "font";
  bytes: Uint8Array;
}
/** Ready to be run: one file of JavaScript, and the pictures and fonts by the names it uses for them. */
export interface Compiled {
  code: string;
  assets: Record<string, Asset>;
}

/** For the database. */
export const freeze = ({ code, assets }: Compiled): Buffer =>
  gzipSync(
    JSON.stringify({
      code,
      assets: Object.entries(assets).map(([name, { type, bytes }]) => [
        name,
        type,
        Buffer.from(bytes).toString("base64"),
      ]),
    }),
  );
export function thaw(frozen: Uint8Array): Compiled {
  const { code, assets } = JSON.parse(gunzipSync(frozen).toString()) as {
    code: string;
    assets: [string, Asset["type"], string][];
  };
  return {
    code,
    assets: Object.fromEntries(
      assets.map(([name, type, bytes]) => [name, { type, bytes: Buffer.from(bytes, "base64") }]),
    ),
  };
}
