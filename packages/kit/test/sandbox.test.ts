import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { zipSync } from "fflate";
import { beforeAll, expect, it } from "vitest";
import { compile } from "../dist/engine/compile.js";
import {
  type Design,
  draw,
  MAX_ZIP_BYTES,
  type Painted,
  pack,
  readDesign,
  readTemplate,
  sampleContext,
  unpack,
} from "../dist/engine/index.js";

/* What somebody could upload to get out, to get at something, or to stop the server. */

const bytes = (text: string) => new TextEncoder().encode(text);
const font = readFileSync(new URL("../library/plain/fonts/Inter-400Regular.ttf", import.meta.url));
let design: Design;
beforeAll(async () => {
  const compiled = await compile("design_system", {
    "font.ttf": font,
    "index.tsx": bytes(`
import regular from "./font.ttf";
import { defineDesignSystem, Page, Text } from "@unite/kit";
export const Sheet = ({ children }) => <Page style={{ padding: 40 }}>{children}</Page>;
export default defineDesignSystem({
  name: "Test", description: "Paper", rules: ["Be brief"], fonts: { Inter: [{ src: regular }] },
  components: { Sheet: "A page" }, specimen: () => <Sheet><Text>Paper</Text></Sheet>,
});`),
  });
  design = { ...compiled, manifest: await readDesign(compiled) };
});

/** A template with this as its page, and this before it. */
const templateOf = (body: string, before = "", more: Record<string, Uint8Array> = {}) =>
  compile("template", {
    ...more,
    "index.tsx": bytes(`
import * as kit from "@unite/kit";
import { Box, defineTemplate, Image, Link, Page, Row, Text, line, z } from "@unite/kit";
import { Sheet } from "@unite/design";
import { useMemo } from "react";
${before}
const Body = ({ config }) => { ${!/^\s*[<{]/.test(body) ? body : `return <Sheet>${body}</Sheet>;`} };
export default defineTemplate({
  name: { en: "Test", de: "Test" }, description: { en: "Test", de: "Test" }, records: [],
  config: z.strictObject({ word: line({ en: "Word", de: "Wort" }, { max: 400 }) }),
  example: { word: "x" },
  component: ({ config }) => <Body config={config} />,
});`),
  });
const context = sampleContext(null, "en");
async function drawn(body: string, before = "", config: object = { word: "x" }) {
  const template = await templateOf(body, before);
  return draw({ template, design, config, context, title: "Test", date: "2026-01-01" });
}
/** What code finds out inside of its machine, as words on the page. */
const says = async (expression: string) =>
  ((await drawn(`<Text>{String(${expression})}</Text>`)) as Painted).words;

it("gives code nothing but the kit: no network, no files, no process, no clock and no chance", async () => {
  const names =
    "process require fetch XMLHttpRequest WebSocket Worker WebAssembly module __dirname Deno Bun navigator location document importScripts SharedArrayBuffer Buffer".split(
      " ",
    );
  const found = await says(`${JSON.stringify(names)}.filter((name) => name in globalThis).join()`);
  expect(found.trim()).toBe("SharedArrayBuffer");
  await expect(says("Math.random()")).rejects.toThrow("random");
  await expect(says("Date.now()")).rejects.toThrow("clock");
  await expect(says("new Date()")).rejects.toThrow("clock");
  await expect(says("new (new Date(0).constructor)()")).rejects.toThrow("clock");
  // The constructor of everything leads to another function in the same machine, and not out of it.
  const way = `kit.Box.constructor("return typeof process + typeof require + typeof fetch")()`;
  expect((await says(way)).trim()).toBe("undefinedundefinedundefined");
});

it("imports only the kit, the design system and the files that came along", async () => {
  for (const [from, why] of [
    ["node:fs", "is not there"],
    ["lodash", "is not there"],
    ["https://example.org/x.js", "is not there"],
    ["/etc/passwd", "is not there"],
    ["../../../etc/passwd", "outside of the package"],
    ["./missing", "There is no file"],
  ])
    await expect(
      templateOf("<Text>x</Text>", `import x from "${from}"; export const y = x;`),
    ).rejects.toThrow(why);
  await expect(says(`import("node:fs")`)).rejects.toThrow("is not there");
  await expect(
    templateOf("<Text>x</Text>", `import x from "./x.wasm"; export const y = x;`, {
      "x.wasm": bytes("x"),
    }),
  ).rejects.toThrow("cannot be imported");
});

it("ends what never ends, and what wants too much", async () => {
  const forever = [
    "while (true) {}",
    "const eat = []; while (true) eat.push(new Array(100000).fill(1));",
    `"x".repeat(2 ** 30);`,
    "const deep = () => deep(); deep();",
    `/^(a+)+$/.test("a".repeat(40) + "b");`,
    // What is outside of the memory of the language counts as well.
    "globalThis.kept = Array.from({ length: 60 }, () => new Uint8Array(10_000_000).fill(1));",
  ];
  await Promise.all(
    forever.map(async (code) =>
      expect(drawn(`${code} return <Sheet><Text>x</Text></Sheet>;`), code).rejects.toThrow(),
    ),
  );
  // It still works for the next one.
  expect((await says("1 + 1")).trim()).toBe("2");
}, 60_000);

it("draws no more than anybody could want", async () => {
  await expect(
    drawn(`{Array.from({ length: 300000 }, (_, i) => <Text key={i}>x</Text>)}`),
  ).rejects.toThrow();
  await expect(
    drawn(`return Array.from({ length: 5000 }, (_, i) => <Page key={i}><Text>x</Text></Page>);`),
  ).rejects.toThrow();
  const nested = `let all = <Text>x</Text>; for (let i = 0; i < 20000; i++) all = <Box>{all}</Box>; return <Sheet>{all}</Sheet>;`;
  await expect(drawn(nested)).rejects.toThrow();
}, 60_000);

it("takes only pictures and links it knows", async () => {
  const sources = [
    "https://example.org/a.png",
    "file:///etc/passwd",
    "/etc/passwd",
    "data:image/png;base64,AAAA",
    "template:other.png",
    "__proto__",
  ];
  for (const src of sources) {
    const result = await drawn(
      `<Text>x</Text><Image src={${JSON.stringify(src)}} style={{ width: 9, height: 9 }} />`,
    ).catch((error: Error) => error);
    if (result instanceof Error) continue;
    expect(result.problems.length, src).toBeGreaterThan(0);
  }
  for (const href of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,x"]) {
    const result = await drawn(`<Text><Link href="${href}">x</Link></Text>`).catch(
      (error: Error) => error,
    );
    if (result instanceof Error) continue;
    expect(Buffer.from((result as Painted).pdf).toString("latin1"), href).not.toContain(href);
  }
});

it("says that nothing came out if the code changes how it answers", async () => {
  for (const answer of ["garbage", "null", '{"problems":[null]}', '{"value":5}', "[]"])
    await expect(
      drawn("<Text>x</Text>", `JSON.stringify = () => ${JSON.stringify(answer)};`).then((made) => {
        if (!("pdf" in made)) throw new Error("No pages");
      }),
      answer,
    ).rejects.toThrow();
});

it("reads only words that people can see", async () => {
  const hidden = [
    `{ color: "#fff" }`,
    `{ color: "transparent" }`,
    `{ color: "rgba(0, 0, 0, 0.05)" }`,
    `{ color: "#0000" }`,
    `{ opacity: 0 }`,
    `{ fontSize: 1 }`,
    `{ backgroundColor: "#123456", color: "#123456" }`,
    `{ transform: "translate(5000, 0)" }`,
    `{ transform: "scale(0.01)" }`,
  ];
  for (const style of hidden) {
    const made = (await drawn(
      `<Text>There</Text><Box style={{ color: "#000" }}><Text style={${style}}>Hidden</Text></Box>`,
    )) as Painted;
    expect(made.words, style).toContain("There");
    expect(made.words, style).not.toContain("Hidden");
  }
  const seen = (await drawn(
    `<Box style={{ backgroundColor: "black", color: "white" }}><Text>White</Text></Box><Text style={{ transform: "rotate(5deg)" }}>Turned</Text>`,
  )) as Painted;
  expect(seen.words).toContain("White");
  expect(seen.words).toContain("Turned");
});

it("believes nothing that is not an ordinary value", async () => {
  const styles = [
    `{ width: NaN }`,
    `{ width: Infinity }`,
    `{ fontSize: -5 }`,
    `{ width: 1e308 }`,
    `{ color: "url(http://example.org)" }`,
    `{ fontFamily: "../../etc/passwd" }`,
    `JSON.parse('{"__proto__":{"polluted":1}}')`,
    `{ toString: () => { throw 1 } }`,
  ];
  for (const style of styles)
    await drawn(`<Text style={${style}}>x</Text>`).catch((error: Error) =>
      expect(error.name, style).toBe("Error"),
    );
  expect(({} as { polluted?: number }).polluted).toBeUndefined();
  expect((await says("1 + 1")).trim()).toBe("2");
});

it("makes the same file from the same config, each time", async () => {
  const hashOf = async () => {
    const { pdf } = (await drawn(`<Text>{config.word}</Text>`, "", { word: "Same" })) as Painted;
    return createHash("sha256").update(pdf).digest("hex");
  };
  expect(await hashOf()).toBe(await hashOf());
});

it("says for each field why its value cannot be", async () => {
  const pathsOf = async (config: object) =>
    (await drawn("<Text>{config.word}</Text>", "", config)).problems.map(({ path }) => path);
  expect(await pathsOf({ word: "x".repeat(401) })).toEqual([["word"]]);
  expect(await pathsOf({ word: 5 })).toEqual([["word"]]);
  expect(await pathsOf({ word: "x", other: 1 })).toHaveLength(1);
  // A field that came later is empty in what was made before.
  expect(await pathsOf({})).toEqual([]);
});

it("opens no ZIP that lies or leads elsewhere", () => {
  const index = { "index.tsx": bytes("x") };
  expect(Object.keys(unpack(zipSync({ folder: index, __MACOSX: { a: bytes("x") } })))).toEqual([
    "index.tsx",
  ]);
  for (const path of ["../index.ts", "a/../../b.ts", "/etc/passwd", "a\\..\\b.ts", "a\u0000.ts"]) {
    // Either refused or left out, and never under a name that leads elsewhere.
    let names = ["index.tsx"];
    try {
      names = Object.keys(unpack(zipSync({ ...index, [path]: bytes("x") })));
    } catch {}
    expect(names, path).toEqual(["index.tsx"]);
  }
  expect(() => unpack(bytes("not a zip"))).toThrow("not a ZIP");
  expect(() => unpack(new Uint8Array(MAX_ZIP_BYTES + 1))).toThrow("too large");
  const zeros = new Uint8Array(40 * 1024 * 1024);
  expect(() => unpack(zipSync({ ...index, "big.txt": zeros }))).toThrow("too large");
  const many = Object.fromEntries(
    Array.from({ length: 400 }, (_, at) => [`f${at}.ts`, bytes("x")]),
  );
  expect(() => unpack(zipSync({ ...index, ...many }))).toThrow("300 files");

  // It says that a file has ten bytes, and inside there are forty million.
  const honest = Buffer.from(zipSync({ "index.tsx": [zeros, { level: 9 }] }));
  const lie = Buffer.from(honest);
  const directory = lie.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  lie.writeUInt32LE(10, directory + 24);
  let size = 0;
  try {
    size = unpack(lie)["index.tsx"]?.length ?? 0;
  } catch {}
  expect(size).toBeLessThanOrEqual(10);
  // Entries that are not compressed and say that there is nothing in them.
  const plain = Buffer.from(zipSync({ "index.tsx": [zeros.subarray(0, 1_000_000), { level: 0 }] }));
  plain.writeUInt32LE(0, plain.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24);
  expect(() => unpack(plain)).toThrow("not a ZIP");
  expect(deflateRawSync(zeros).length).toBeLessThan(100_000);
});

it("packs the same files into the same ZIP, in whatever order they come", () => {
  const [a, b] = [bytes("a"), bytes("b")];
  expect(pack({ "index.tsx": a, "b.ts": b }).hash).toBe(pack({ "b.ts": b, "index.tsx": a }).hash);
});

it("makes a plain picture of whatever is one, and reads no other file for it", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="40" height="40">
<image width="40" height="40" xlink:href="file://${new URL("../../../apps/website/src/demo/people/mia.webp", import.meta.url).pathname}"/><script>alert(1)</script></svg>`;
  const { assets } = await templateOf(
    `<Image src={x} style={{ width: 9 }} />`,
    `import x from "./x.svg";`,
    {
      "x.svg": bytes(svg),
    },
  );
  const [picture] = Object.values(assets);
  expect(picture?.type).toBe("image");
  const { default: sharp } = await import("sharp");
  const { channels } = await sharp(Buffer.from(picture?.bytes ?? [])).stats();
  // Nothing of the picture it points to is on it.
  expect(Math.max(...channels.slice(0, 3).map(({ stdev }) => stdev))).toBe(0);
  const noise = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><filter id="n"><feTurbulence baseFrequency="2"/></filter><rect width="900" height="900" filter="url(#n)"/></svg>`,
  );
  const names = ["a", "b", "c", "d", "e"].map((name) => `${name}.svg`);
  await expect(
    templateOf(
      `<Text>{[${names.map((_, at) => `x${at}`)}].join()}</Text>`,
      names.map((name, at) => `import x${at} from "./${name}";`).join(""),
      Object.fromEntries(names.map((name) => [name, noise])),
    ),
  ).rejects.toThrow("too large");
  const bomb = `<svg xmlns="http://www.w3.org/2000/svg" width="90000" height="90000"/>`;
  await expect(
    templateOf(`<Image src={x} />`, `import x from "./x.svg";`, { "x.svg": bytes(bomb) }),
  ).rejects.toThrow("not a picture");
  await expect(
    templateOf(`<Image src={x} />`, `import x from "./x.png";`, { "x.png": bytes("MZ") }),
  ).rejects.toThrow("not a picture");
});

it("reads the design system and the template it is given, and nothing that is not one", async () => {
  const odd = await compile("template", { "index.tsx": bytes("export default 5;") });
  await expect(readTemplate(odd, design)).rejects.toThrow();
  const none = await compile("template", { "index.tsx": bytes("export const x = 1;") });
  await expect(readTemplate(none, design)).rejects.toThrow();
});

it("draws what the guide shows, which is all that whoever starts without a template has", async () => {
  const guide = readFileSync(new URL("../library/GUIDE.md", import.meta.url), "utf8");
  const [system = "", template = ""] = [...guide.matchAll(/```tsx\n([\s\S]*?)```/g)].map(
    ([, code]) => code ?? "",
  );
  const logo = bytes(
    `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="24"><path d="M0 0h90v24H0z"/></svg>`,
  );
  const files = { "Brand-Regular.ttf": font, "logo.svg": logo, "index.tsx": bytes(system) };
  const compiled = await compile("design_system", files);
  const brand = { ...compiled, manifest: await readDesign(compiled) };
  const note = await compile("template", { "index.tsx": bytes(template) });
  const { example: config } = await readTemplate(note, brand);
  const request = { template: note, design: brand, config, context, title: "Test" };
  const { problems, words } = (await draw({ ...request, date: "2026-01-01" })) as Painted;
  expect(problems).toEqual([]);
  expect(words).toContain("Your desk: By the window.");
});
