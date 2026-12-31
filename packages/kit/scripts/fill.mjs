const WORDS =
  "Wir **prüfen** gemeinsam die Übersichtlichkeit der Öffnungszeiten, bevor die Geschäftsführung über Straßenbahnhaltestellen und Größenordnungen entscheidet – „ganz sicher“ & *ohne* Eile. ".repeat(
    80,
  );
/** Fields for figures, prices and the like are no longer than that. */
const SHORT = 16;
let turn = 0;
/** Starts at another word each time, so that it can be told which field something comes from. */
const words = (max) => {
  const starts = [...WORDS.slice(0, 190).matchAll(/(^|(?<= ))\p{L}/gu)].map(({ index }) => index);
  const cut = WORDS.slice(starts[turn++ % starts.length]).slice(0, max);
  // Marks that are cut in half are none.
  return cut.length < 30 ? cut.replace(/\*/g, "") : cut;
};

/**
 * Makes a config out of its schema: with `share` 1 every text and list is as long as it may be, with 0 as short, and with "amounts"
 * every short line is a number that cannot be split. */
export function fillUp(schema, share = 1, root = schema, depth = 0) {
  if (schema.$ref) return fillUp(root.$defs[schema.$ref.split("/").pop()], share, root, depth);
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[share ? schema.enum.length - 1 : 0];
  if (schema.oneOf ?? schema.anyOf)
    return fillUp((schema.oneOf ?? schema.anyOf)[0], share, root, depth);
  if (schema.type === "object")
    return Object.fromEntries(
      (schema.required ?? []).map((name) => [
        name,
        fillUp(schema.properties[name], share, root, depth + 1),
      ]),
    );
  if (schema.type === "array") {
    const least = schema.minItems ?? 0;
    const count = share ? Math.min(schema.maxItems ?? 8, 24) : least;
    const kinds = schema.items.oneOf ?? schema.items.anyOf;
    return Array.from(
      {
        length:
          kinds && share ? Math.min(schema.maxItems ?? 50, Math.max(count, kinds.length)) : count,
      },
      (_, index) =>
        fillUp(kinds ? kinds[index % kinds.length] : schema.items, share, root, depth + 1),
    );
  }
  if (schema.type === "boolean") return Boolean(share);
  if (schema.type === "number" || schema.type === "integer")
    return share
      ? Math.min(schema.maximum ?? 1_234_567, 1_234_567)
      : Math.max(schema.minimum ?? 0, 0);
  if (schema.kind === "image") return "";
  if (schema.kind === "day") return share ? "2026-09-30" : "";
  if (share === "amounts" && schema.kind === "line" && schema.maxLength <= SHORT)
    return "1.240.000€".slice(0, schema.maxLength);
  const least = schema.minLength ?? 0;
  const made = share ? words(schema.maxLength ?? 100) : "x".repeat(least);
  return schema.kind === "line" ? made.replace(/\*/g, "") : made;
}
