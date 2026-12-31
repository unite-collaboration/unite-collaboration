# Making a template or a design system

A template turns a config into pages. It is a React component with a strict schema: people fill in the fields, unite draws the PDF, and no
AI has any part in that. The same config always gives the same pages.

- A **design system** is the look: fonts, colours, components and the rules for using them. It is a folder with an `index.tsx` whose default
  export is `defineDesignSystem({ … })`, and which exports the components that `components` names. Fonts and pictures lie next to it.
- A **template** belongs to exactly one design system, for good. It is a folder with an `index.tsx` whose default export is
  `defineTemplate({ … })`, and with whatever else it imports.
- An **asset** is one use of a template: a config, and the record it is about.

## A whole template

```tsx
import { defineTemplate, group, line, list, text, z } from "@unite/kit";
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
    steps: list(
      { en: "Steps", de: "Schritte" },
      group(
        { en: "Step", de: "Schritt" },
        {
          title: line({ en: "Title", de: "Titel" }, { max: 60 }),
          words: text({ en: "Words", de: "Worte" }, { max: 300 }),
        },
      ),
      { max: 6 },
    ),
  }),
  example: { greeting: "Welcome, Mira!", steps: [{ title: "Your desk", words: "By the window." }] },
  start: ({ record }) => ({ greeting: `Welcome, ${record?.title ?? ""}!`, steps: [] }),
  component: ({ config, record, own }) => {
    /* pages, made with the components of the design system */
  },
});
```

The components (`Sheet` and so on) are only an example: which ones there are, and what they take, differs with each design system. Read
its `rules` and `components`, and the source of a template that is made with it.

## What is possible

- Imports: `react`, `@unite/kit`, in a template also `@unite/design`, and files of its own (`.tsx`, `.ts`, `.json`, `.png`, `.jpg`, `.webp`, `.svg`,
  and fonts in a design system or a template). Nothing else, and no packages.
- The code runs in a sandbox without network, files, clock and random numbers, and for a few seconds at most. `today` is known only in `start`.
- Draw with `Page`, `Box`, `Text`, `Image`, `Link` and the drawings of the kit. HTML elements do not exist. Styles are flexbox, as in React Native.
- State and effects do not make sense: it is drawn once.
- `break` starts a new page only for what lies directly in a `Page`.
- Up to 10 MB as a ZIP, 300 files.

## What makes a good one

- **It starts from the record.** `start` fills in what can be known from `record`, `own` and `today`, without making anything up. What always follows
  from the record is read from it in the component and is no field.
- **The config is small.** Only what somebody wants to decide. Every field has a label in English and German, and a `max` that fits its place.
- **It never shrinks or cuts words.** What does not fit is a problem that people see at the field. `single` pages have to fit with every field full.
- **It works half filled.** Whatever is empty disappears along with its heading.
- **It speaks both languages.** Fixed words go through `t(de, en)` of `useAsset()`. A template whose words do not depend on a record has
  `language: language()` in its config.
- **`prints: "invoice"` or `"proposal"`** is for the one that draws the invoice or the proposal itself. What the law wants on an invoice then has to be on the
  pages: names, addresses, VAT numbers, number, dates, every line item, net, tax and total.

When you publish it, it is checked, and drawn once with its `example`. Whatever is wrong is said in words. Assets that exist keep the release they were made with
until somebody takes over the new one. A new release of a design system has to work with all of its templates.
