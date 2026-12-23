import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";

/**
 * Stands in for Google while developing: whoever opens it chooses who they are, without a password. It
 * remembers nothing, because everything it has to know later is in the code it hands out. People keep their
 * account, because their id comes from their address.
 */
const PEOPLE = [
  { name: "Mira Example", email: "mira@example.org", note: "Member through the company" },
  { name: "Jonas Example", email: "jonas@example.org", note: "Member through the company" },
  { name: "Guest", email: "guest@gmail.com", note: "Member through a single address" },
  { name: "Stranger", email: "stranger@elsewhere.example", note: "Not a member" },
];

const askedSchema = z.object({
  client_id: z.string(),
  redirect_uri: z.url({ hostname: /^(localhost|127\.0\.0\.1)$/ }),
  scope: z.string(),
  state: z.string(),
  nonce: z.string(),
  code_challenge: z.string(),
});
const chosenSchema = askedSchema.extend({ email: z.email(), name: z.string() });

/** A face for everybody: always the same one for the same address. */
function portrait(seed: string) {
  const bytes = hash(seed).digest();
  const pick = (index: number, choices: string[]) =>
    choices[(bytes[index] ?? 0) % choices.length] ?? "";
  const skin = pick(0, ["#f6d0b1", "#e0ac84", "#b97a56", "#8a5638"]);
  const hair = pick(1, ["#2b1b12", "#6b3f1d", "#b5651d", "#d9b36c", "#4a4a55"]);
  const shirt = pick(2, ["#1d4ed8", "#0f766e", "#b45309", "#6d28d9", "#be123c"]);
  const back = pick(3, ["#dbeafe", "#dcfce7", "#fef3c7", "#ede9fe", "#ffe4e6"]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="${back}"/><ellipse cx="128" cy="262" rx="92" ry="72" fill="${shirt}"/>
<rect x="106" y="150" width="44" height="50" rx="20" fill="${skin}"/><circle cx="128" cy="98" r="68" fill="${hair}"/>
<ellipse cx="128" cy="116" rx="50" ry="58" fill="${skin}"/><path d="M76 100q52-50 104 0-8-62-52-62t-52 62" fill="${hair}"/>
<circle cx="109" cy="118" r="6"/><circle cx="147" cy="118" r="6"/>
<path d="M108 144q20 18 40 0" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/></svg>`;
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const hash = (text: string) => createHash("sha256").update(text);

function page(query: URLSearchParams) {
  const asked = askedSchema.parse(Object.fromEntries(query));
  const link = (path: string, more = {}) =>
    escapeHtml(`${path}?${new URLSearchParams({ ...asked, ...more })}`);
  const people = PEOPLE.map(
    ({ name, email, note }) =>
      `<a href="${link("/choose", { name, email })}"><b>${name}</b><span>${email}</span><small>${note}</small></a>`,
  );
  const hidden = Object.entries(asked).map(
    ([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`,
  );
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Stand-in for Google</title>
<style>
  :root { color-scheme: light dark; font: 16px/1.5 system-ui; }
  body { max-width: 24rem; margin: 10vh auto; padding: 0 1rem; }
  h1 { font-size: 1.25rem; }
  a, form { display: grid; padding: .75rem 0; border-top: 1px solid #8884; color: inherit; }
  a { text-decoration: none; }
  a:hover b { text-decoration: underline; }
  small { opacity: .7; }
  form { gap: .5rem; }
  input, button { font: inherit; padding: .4rem .6rem; }
</style>
<h1>Who do you want to be?</h1>
<p>This stands in for Google during development.</p>
${people.join("\n")}
<form action="/choose">
  ${hidden.join("\n  ")}
  <label for="name">Somebody else</label>
  <input id="name" name="name" placeholder="Name" required>
  <input name="email" type="email" placeholder="name@example.org" aria-label="Email" required>
  <button>Continue</button>
</form>
<a href="${link("/cancel")}">Cancel</a>
</html>`;
}

function comeBack(query: URLSearchParams, answer: Record<string, string>) {
  const { redirect_uri, state } = askedSchema.parse(Object.fromEntries(query));
  return `${redirect_uri}?${new URLSearchParams({ state, ...answer })}`;
}

function choose(query: URLSearchParams) {
  return comeBack(query, { code: encode(chosenSchema.parse(Object.fromEntries(query))) });
}

/** Undefined if the code is not for whoever brings it. */
function token(input: URLSearchParams, origin: string) {
  const chosen = chosenSchema.parse(
    JSON.parse(Buffer.from(input.get("code") ?? "", "base64url").toString()),
  );
  const challenge = hash(input.get("code_verifier") ?? "").digest("base64url");
  if (chosen.code_challenge !== challenge) return undefined;
  const email = chosen.email.toLowerCase();
  const company = email.split("@")[1];
  const claims = {
    iss: "https://accounts.google.com",
    aud: chosen.client_id,
    exp: Math.floor(Date.now() / 1_000) + 3_600,
    nonce: chosen.nonce,
    sub: hash(email).digest("hex"),
    email,
    email_verified: true,
    name: chosen.name,
    picture: `${origin}/photo/${encodeURIComponent(email)}`,
    // Google names a company only for accounts that belong to one.
    ...(company !== "gmail.com" && { hd: company }),
  };
  return {
    access_token: "development",
    refresh_token: "development",
    id_token: `${encode({ alg: "none" })}.${encode(claims)}.`,
    scope: chosen.scope,
  };
}

export async function startStandIn(port: number) {
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    const json = (status: number, body: object) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const lead = (location: string) => response.writeHead(302, { location }).end();
    try {
      if (pathname === "/auth") {
        const html = page(searchParams);
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
      } else if (pathname === "/choose") lead(choose(searchParams));
      else if (pathname === "/cancel") lead(comeBack(searchParams, { error: "access_denied" }));
      else if (pathname === "/token") {
        let body = "";
        for await (const chunk of request) body += chunk;
        const answer = token(new URLSearchParams(body), `http://${request.headers.host}`);
        json(answer ? 200 : 400, answer ?? { error: "invalid_grant" });
      } else if (pathname.startsWith("/photo/")) {
        response.writeHead(200, { "content-type": "image/svg+xml" }).end(portrait(pathname));
      } else if (pathname === "/revoke") json(200, {});
      else json(404, { error: "not_found" });
    } catch (error) {
      json(400, { error: "invalid_request", details: String(error) });
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(port, "localhost", resolve);
  });
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    stop: () => new Promise((resolve) => server.close(resolve).closeAllConnections()),
  };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  if (process.env.GOOGLE_STAND_IN) {
    const { url } = await startStandIn(Number(new URL(process.env.GOOGLE_STAND_IN).port));
    console.log(`Standing in for Google on ${url}`);
  } else {
    // Turned off. Ending would look like a failure.
    setInterval(() => {}, 2 ** 30);
  }
}
