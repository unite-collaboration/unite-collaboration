/** Where people open unite. Never taken from a request: anyone could send one with another address. */
export function publicUrl(): URL {
  const url = new URL(process.env.PUBLIC_URL || "http://localhost:3000");
  if (!/^https?:$/.test(url.protocol)) throw new Error("PUBLIC_URL has to start with https://");
  return url;
}

/** A page of the app. */
export const pageUrl = (...path: string[]) => new URL(`/${path.join("/")}`, publicUrl()).href;
