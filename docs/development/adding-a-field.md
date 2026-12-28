# Add a field

One change through all parts of unite, from the schema to the screen.

Say every project should have a colour. These are the places to touch.

## 1. The contract

In `packages/contracts/src/entities.ts`, add it to the fields, and say what it is to begin with:

```ts
const projectFields = z.strictObject({
  // …
  colour: shortText.describe("Shown next to the name"),
});
```

```ts
project: {
  // …
  defaults: { colour: "", /* … */ },
},
```

Texts use `line`, `shortText`, `longText` or `text(max)`, never a bare `z.string()`: they take out what Postgres cannot
store. The description is what agents read, and what appears in [Records](../../apps/docs/src/content/docs/reference/records.mdx).

If the field contains an id, `relations.ts` has to say what happens when the other record is deleted. If in doubt, it is a
`link`.

## 2. The database

Add the column to `apps/api/src/database/schema.ts`, with the same name and the same limits, and with a default for the
projects that are already there. Then make the migration:

```bash
pnpm build
pnpm --filter @unite/api db:generate
```

Read what it wrote in `apps/api/migrations`, and commit it.

## 3. The app

Nothing, most of the time. The page of a project shows every field, agents can use it, and devices load everything anew
because the fields have changed. Two things are left to decide:

- Should it be a column in tables, or on the cards of a board? That is in `apps/web/src/lib/lists.ts`.
- Is its name good enough for people? If not, `apps/web/src/lib/fields.ts` has a list of better ones.

## 4. A test

`apps/api/test/entities.test.ts` checks what the contracts and the database have to agree on. Add a case if your field
has a rule of its own.

> [!NOTE]
> Records and fields are fixed on purpose, so that everybody, and every agent, can rely on them. Open an issue before you add
> one for everybody.
