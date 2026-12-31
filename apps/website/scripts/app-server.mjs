/**
 * Lets the app for iOS and macOS show the demo, as if it was a server: `node scripts/app-server.mjs`, after `pnpm build:site`.
 * `apps/apple/scripts/pictures.sh` takes the pictures for the website and the docs from it. Only for that: nobody can sign in.
 */
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const types = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

/** Runs in the page before anything else. */
function prepare() {
  // Always the same Thursday, so that a picture changes only if the app does.
  const Real = Date;
  const shift = new Real("2026-10-15T10:24:00") - Real.now();
  globalThis.Date = class extends Real {
    constructor(...given) {
      super(...(given.length ? given : [Real.now() + shift]));
    }
    static now() {
      return Real.now() + shift;
    }
  };
  // The app goes to a page without loading it. Here, each picture begins anew.
  addEventListener("popstate", () => location.reload());

  const press = (selector, text) =>
    [...document.querySelectorAll(selector)]
      .find((each) => each.textContent.trim().includes(text))
      ?.click();
  // To record, somebody has to press the button by hand: `PicturesTests.swift` does.
  const boxes = () => [...document.querySelectorAll('.bn-editor input[type="checkbox"]')];
  const deeds = {
    // Before anybody has worked through a list, and with one thing less in it.
    untick: () => {
      for (const box of boxes()) if (box.checked) box.click();
    },
    decide: () => boxes().at(-1)?.click(),
    // What came of a meeting is below its result.
    outcome: () => {
      const show = () =>
        [...document.querySelectorAll("h2, h3")]
          .find((each) => each.textContent.includes("What came of it"))
          ?.scrollIntoView({ block: "start" });
      show();
      // Once more, if the page was not as long yet.
      setTimeout(show, 2_000);
    },
    pay: () => press("button", "Mark as paid"),
    conversation: () => press("a", "Studio"),
    search: () => {
      globalThis.uniteCommand = "search";
      dispatchEvent(new Event("unite:command"));
      setTimeout(() => {
        const field = document.querySelector('[role="dialog"] input');
        const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
        set.call(field, "programme");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }, 800);
    },
  };
  const deed = deeds[new URLSearchParams(location.search).get("do")];
  // The colleagues in the demo stop while nobody looks: then nothing on the picture depends on how long it took.
  if (new URLSearchParams(location.search).get("do") === "still") {
    Object.defineProperty(document, "hidden", { get: () => true });
  }
  if (deed) setTimeout(deed, 3_500);
}
// Nothing that only says where the cursor is.
const extra = `<style>* { caret-color: transparent !important }</style><script>(${prepare})()</script>`;

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  if (pathname === "/api/health") {
    response.setHeader("content-type", "application/json");
    return response.end(JSON.stringify({ status: "ok", name: "unite", apps: 1 }));
  }
  if (pathname === "/" || pathname === "/demo/") {
    const page = await readFile(join(dist, "demo/index.html"), "utf8");
    response.setHeader("content-type", types[".html"]);
    return response.end(page.replace("<head>", `<head>${extra}`));
  }
  const file = join(dist, normalize(decodeURIComponent(pathname)));
  const isThere = file.startsWith(dist) && (await stat(file).catch(() => undefined))?.isFile();
  if (!isThere) return response.writeHead(404).end();
  response.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(response);
}).listen(Number(process.env.PORT ?? 3000), "127.0.0.1");
