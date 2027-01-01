# The library

Two design systems and a hundred templates made with them, all of them invented and with invented data only. **Nobody gets them with
unite:** a workspace starts without any. They are for the tests, which draw all of them, and for the demo and its pictures.

Only `plain/invoice` and `plain/proposal` are built into the app, see `builtIn` in `scripts/library.mjs`. They are the neutral layout of an invoice and a
proposal as long as nobody has chosen a template, and never appear as one.

- `plain`: calm paper for everyday business. `feuilleton`: the look of a magazine, for slides, posters, cards and things to read.
- `<design>/index.tsx` is the design system. `<design>/templates/<name>.tsx` is one template, in one file.

A template imports only from `react`, `@unite/kit` (`packages/kit/src`) and `@unite/design`, which is the design system next to it.
Read `rules` and `components` at the end of its `index.tsx` first, and `plain/templates/proposal.tsx`, `plain/templates/invoice.tsx`
and `feuilleton/templates/story-deck.tsx` as examples.

## What makes a good one

- **It starts from the record.** `start` fills in what can be known from `record`, `own` and `today`: titles, people, tasks, sections
  of a text (`sectionsOf`), without making anything up. What stays the same comes from the record in the component, not from the config.
- **The config is small.** Only what somebody wants to decide. Each field has a short label in English and German, and a `max` that
  fits its place: a page on which everything has to fit must still fit when all fields are full.
- **It works half filled.** Whatever is empty disappears along with its heading, and nothing breaks.
- **It speaks both languages.** Fixed words go through `t(de, en)` of `useAsset`. Templates that are about no particular record, or whose words
  are written for it, have `language: language()` in their config.
- **It breaks well.** `together` for what belongs together, `Table` for rows, `Heading` for headings.
- **It is right.** Legal texts are short, neutral and say what is to be filled in. Numbers are never invented by the component.

## Look at it

```bash
pnpm --filter @unite/kit build            # once, and after a change to src
node scripts/look.mjs plain/letter        # the example, as look/plain-letter.png
node scripts/look.mjs --start plain/letter   # what somebody gets who starts it from a record
node scripts/look.mjs --full plain/letter    # every field as long as it may be
node scripts/look.mjs --empty plain/letter
npx tsc --noEmit -p library/plain
```

`"x does not fit"` with `--full` is fine only where people add as many pages as they want. `pnpm test` draws all of them.
