---

title: Templates and design systems
description: Make a layout of your own for the PDFs unite draws.
---

A template turns a config into pages. It is a React component with a strict schema, and you upload it as files. There is no
editor for it in unite: the files are the template, wherever you keep them.

## Let your agent do it

An agent that is [connected](/docs/agents/connect/) can do all of it. Tell it what you need, and give it an example of how it should look:

> Make a design system from our brand guide in the files, and a template for a workshop agenda with it.

It reads `template_guide`, which has the rules, a whole example and the types of everything there is. It publishes the files with `publish_template`, is told
what is wrong with them, and looks at the pages with `look_at_asset`. For large files, such as fonts, it gets an address from `create_upload`.

## Or by hand

The [guide](https://github.com/unite-collaboration/unite-collaboration/blob/main/packages/kit/library/GUIDE.md) is the same one agents read. It has a
whole design system and a whole template to begin with. Start with the design system, because every template belongs to one: under _Assets_, _Design systems_, choose _New design
system_ and drop its ZIP there. Then a template:

1. Make a folder with an `index.tsx`:

   ```tsx
   import { defineTemplate, line, text, z } from "@unite/kit";
   import { Sheet, Title, Paragraph } from "@unite/design";

   export default defineTemplate({
     name: { en: "Welcome note", de: "Willkommensgruß" },
     description: {
       en: "For the first day of somebody new.",
       de: "Für den ersten Tag von jemand Neuem.",
     },
     records: ["contact"],
     config: z.strictObject({
       greeting: line({ en: "Greeting", de: "Gruß" }, { min: 1, max: 60 }),
       words: text({ en: "Words", de: "Worte" }, { max: 600 }),
     }),
     example: { greeting: "Welcome, Mira!", words: "Your desk is by the window." },
     start: ({ record }) => ({ greeting: `Welcome, ${record?.title ?? ""}!` }),
     component: ({ config }) => (
       <Sheet>
         <Title>{config.greeting}</Title>
         <Paragraph>{config.words}</Paragraph>
       </Sheet>
     ),
   });
   ```

   `Sheet`, `Title` and `Paragraph` are from the design system. Each has components of its own: its page lists them.

2. Put the folder into a ZIP, together with the pictures and other files it imports.
3. Under _Assets_, _Templates_, choose _New template_ and the design system it belongs to, and drop the ZIP there.

unite checks the files and draws the `example`. If something is wrong, it says what and in which line, and nothing changes.

A design system works the same way, with `defineDesignSystem` and its fonts as files. Two of them have nothing in common but the way they are
described: a template belongs to one of them, and cannot move to another.

## What code can do

|              |                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Import       | `react`, `@unite/kit`, `@unite/design` and its own files. No packages                                                |
| Files        | `.tsx`, `.ts`, `.jsx`, `.js`, `.json`, pictures as `.png`, `.jpg`, `.webp`, `.svg`, fonts as `.ttf`, `.otf`, `.woff` |
| Size         | 10 MB as a ZIP, 30 MB unpacked, 300 files                                                                            |
| Time         | 8 seconds                                                                                                            |
| Pages        | 400                                                                                                                  |
| Not possible | Network, clock, random numbers, HTML, and records other than the one it is about                                     |

The same config has to give the same page for ever, so there is no clock and nothing random. `start` gets `today`.

The code runs in a JavaScript machine of its own, made of WebAssembly, in a process that has no access to the database, to secrets or to files.

## New versions

Upload the files again on the page of the template, or with its `id` through MCP. What exists already stays as it is:

- **Assets** keep the version they were made with, until somebody chooses _Update_.
- **A design system** gets a new version only if all of its templates still work with it.
- **Proposals and invoices** that nobody has sent yet use the latest one.

## Invoices and proposals

With `prints: "invoice"` or `prints: "proposal"`, a template draws the record itself, and can be chosen in the settings. Everything the law wants on an invoice then has to
be on its pages. unite reads them to make sure, and otherwise uses its own. The electronic invoice inside the file always comes from unite.
