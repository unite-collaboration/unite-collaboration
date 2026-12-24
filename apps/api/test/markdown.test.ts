import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { loadBody } from "../src/documents/body.js";
import { fromMarkdown, replaceBlocks, toBlocks, toMarkdown } from "../src/documents/body-editor.js";

/** Through the editor's own format, as it is stored. */
function store(markdown: string) {
  const doc = loadBody([]);
  replaceBlocks(doc, fromMarkdown(markdown));
  return toBlocks(doc);
}
const again = (markdown: string) => toMarkdown(store(markdown)).trim();

const [task, person] = [randomUUID(), randomUUID()];

/** What is written this way stays exactly the same. */
const stable: Record<string, string> = {
  styles: "Some **bold**, *italic*, ~~gone~~, `code`, <u>under</u> and **bold *both* bold**.",
  link: "See [the site](https://example.org/a?b=c) and <https://example.org>.",
  "line break": "One\\\nTwo **three**\\\n**four**",
  headings: "# One\n\n## Two\n\n###### Six",
  lists: "* One\n  * Inside\n    1. Deep\n    2. Deeper\n* Two",
  checks: "* [ ] Open\n  * [x] Done\n* [ ] Also open",
  "ordered from": "4. Four\n5. Five",
  quote: "> Said\n>\n> * by somebody",
  code: "```js\n<details>\nconst a = 1;\n</details>\n```",
  table: "| A | B |\n| - | - |\n| **1**<br>2 | x \\| y |",
  divider: "Above\n\n---\n\nBelow",
  picture: '![name.png](/api/files/1/content "What it shows")',
  file: `[plan.pdf](/api/files/${task}/content)`,
  mentions: `Ask [Anna](unite:member/${person}) about [the *task*](unite:task/${task}).`.replaceAll(
    "*",
    "",
  ),
  toggle: "<details><summary>More</summary>\n\nHidden **text**\n\n* List\n\n</details>\n\nAfter",
  "toggle as heading": "<details><summary>## Part *one*</summary>\n\nText\n\n</details>",
  "empty toggle": "<details><summary>Nothing</summary>\n\n</details>",
  callout: "> [!NOTE] 💡 blue\n> First\n>\n> Second\n>\n> * One\n> * Two",
  "callout with a letter as icon": "> [!NOTE] ℹ️ blue\n> Know this",
  "callout without icon": "> [!NOTE] red\n> Watch out",
  "looks like a list": "<details><summary>1\\. First</summary>\n\n</details>",
  signs: "5 \\* 3 is not \\_this\\_ and # no heading, 1 < 2, \\[!NOTE]",
};

it.each(Object.entries(stable))("keeps %s", (_name, markdown) => {
  expect(again(markdown)).toBe(markdown);
});

it("keeps all of it inside of each other", () => {
  const markdown = `# Plan

* Point

  * With more

  <details><summary>In a list, with [Task](unite:task/${task})</summary>

  Text

  > [!NOTE] 🔥 red
  > Callout in a toggle in a list
  >
  > <details><summary>### Toggle in a callout</summary>
  >
  > * [ ] Ask [Anna](unite:member/${person})
  >   * [x] Done
  >
  > \`\`\`
  > </details>
  > \`\`\`
  >
  > </details>
  >
  > Last line

  </details>
* Next point

> [!NOTE] ⚠️ amber
> One
>
> Two

After`;
  const once = again(markdown);
  expect(again(once)).toBe(once);
  const [, list, , callout] = store(markdown);
  const [, toggle] = list?.children ?? [];
  expect(toggle).toMatchObject({
    type: "toggleListItem",
    content: [
      { text: "In a list, with " },
      { type: "mention", props: { entity: "task", id: task, title: "Task" } },
    ],
    children: [
      { type: "paragraph" },
      {
        type: "callout",
        props: { icon: "🔥", color: "red" },
        children: [
          { type: "heading", props: { level: 3, isToggleable: true } },
          { type: "paragraph" },
        ],
      },
    ],
  });
  expect(callout).toMatchObject({ type: "callout", children: [{ type: "paragraph" }] });
  expect(once).toBe(markdown);
});

it("takes what others write a little differently", () => {
  const [toggle, after] = store(
    "<details>\n<summary>Title</summary>\nText right away\n- One\n</details>\nAfter",
  );
  expect(toggle).toMatchObject({
    type: "toggleListItem",
    content: [{ text: "Title" }],
    children: [{ type: "paragraph" }, { type: "bulletListItem" }],
  });
  expect(after).toMatchObject({ type: "paragraph", content: [{ text: "After" }] });
  expect(store("> [!WARNING]\n> Careful")).toMatchObject([
    { type: "callout", props: { icon: "⚠️", color: "amber" }, content: [{ text: "Careful" }] },
  ]);
  expect(store("> [!NOTE] 💡 blue\n>\n> Later")).toMatchObject([
    { type: "callout", content: [{ text: "Later" }], children: [] },
  ]);
  expect(store("Text ![a](https://example.org/a.png) more")).toMatchObject([
    { type: "paragraph" },
    { type: "image", props: { url: "https://example.org/a.png" } },
    { type: "paragraph" },
  ]);
  expect(store("[x][y]\n\n[y]: https://example.org")).toMatchObject([
    { content: [{ type: "link", href: "https://example.org" }] },
  ]);
  // A toggle nobody closed still holds what follows.
  expect(store("<details><summary>Open</summary>\n\nInside")).toMatchObject([
    { type: "toggleListItem", children: [{ type: "paragraph" }] },
  ]);
  expect(store("")).toMatchObject([{ type: "paragraph" }]);
});

it("reads headings in toggles also as HTML", () => {
  expect(again("<details>\n<summary><h2>Part *one*</h2></summary>\n\nText\n\n</details>")).toBe(
    stable["toggle as heading"],
  );
});

it("does not take forever for many emojis that are no icon", () => {
  const started = performance.now();
  again(`> [!NOTE] ${"😀".repeat(32)}x`);
  expect(performance.now() - started).toBeLessThan(5_000);
});
