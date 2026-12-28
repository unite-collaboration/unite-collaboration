/**
 * Reads long texts from elsewhere. Runs as a process of its own: a text that was made for it, such as one with thousands of
 * lists inside of each other, takes minutes to read, and nobody else could do anything until then.
 *
 * No static relative imports, see `Helper`.
 */
const isSource = import.meta.url.endsWith(".ts");
const markdown: Promise<typeof import("./markdown.js")> = import(
  new URL(isSource ? "./markdown.ts" : "./markdown.js", import.meta.url).href
);

process.on("message", async (text: string) => {
  try {
    const { fromMarkdown } = await markdown;
    process.send?.({ ok: true, value: fromMarkdown(text) });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());
