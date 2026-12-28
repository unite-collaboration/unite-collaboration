/** Where people open unite. Never taken from a request: anyone could send one with another address. */
export function publicUrl(): URL {
  const address = process.env.PUBLIC_URL || "http://localhost:3000";
  if (!URL.canParse(address) || !/^https?:$/.test(new URL(address).protocol)) {
    throw new Error("PUBLIC_URL has to start with https://, such as https://unite.example.org");
  }
  return new URL(address);
}

/** A page of the app. */
export const pageUrl = (...path: string[]) => new URL(`/${path.join("/")}`, publicUrl()).href;

/** The own computer, or a name that means something only in the own network, such as that of a container. */
export const isWithinNetwork = ({ hostname }: URL) =>
  /^(localhost|[\w-]+|127\.[\d.]+|\[::1\])$/.test(hostname);
