import type {
  AssetConfig,
  AssetProblem,
  AssetSubject,
  EntityType,
  Json,
  LibraryEntry,
} from "@unite/contracts";
import { assetSubjects } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { language, type Text, t, translate } from "./i18n";
import { titleOf } from "./links";

export type Asset = LocalEntity<"asset">;
export type Template = LocalEntity<"template">;
export type DesignSystem = LocalEntity<"design_system">;

export const canHaveAssets = (type: EntityType): type is AssetSubject =>
  (assetSubjects as readonly EntityType[]).includes(type);

/** What something is called in the language of this person. */
export const inOwnWords = (both: { en: string; de: string }) => both[language];

/* ------------------------------------------------------------ what can be filled in */

/** A field the way the template describes it in its JSON schema, see `fields.ts` in the kit. */
export interface ConfigNode {
  kind?: string;
  title?: string;
  titleDe?: string;
  description?: string;
  descriptionDe?: string;
  options?: Record<string, string | { en: string; de: string }>;
  enum?: string[];
  properties?: Record<string, ConfigNode & { const?: string }>;
  items?: ConfigNode;
  oneOf?: ConfigNode[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
}

export type Path = (string | number)[];

const isGerman = language === "de";
export const nameOfNode = (node: ConfigNode, name = "") =>
  (isGerman && node.titleDe) || node.title || name;
export const hintOfNode = (node: ConfigNode) =>
  (isGerman && node.descriptionDe) || node.description;
export function nameOfConfigOption(node: ConfigNode, option: string) {
  const label = node.options?.[option] ?? option;
  return typeof label === "string" ? label : label[language];
}

/** The fields of a group or of the whole config, without the one that only says which layout it is. */
export const partsOf = ({ properties = {} }: ConfigNode) =>
  Object.entries(properties).filter(([name, { const: fixed }]) => !(name === "layout" && fixed));

const layoutOf = (node: ConfigNode) => node.properties?.layout?.const ?? "";
/** Which layouts there are to choose from. */
export const layoutsOf = (node: ConfigNode) =>
  (node.oneOf ?? []).map((each) => ({ layout: layoutOf(each), node: each }));

const asObject = (value: Json | undefined): AssetConfig =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

/** The layout a value has, or the first one. */
export function chosenLayout(node: ConfigNode, value: Json | undefined) {
  const layouts = layoutsOf(node);
  const { layout } = asObject(value);
  return layouts.find((each) => each.layout === layout) ?? layouts[0];
}

/** With nothing in it yet. */
export function emptyValue(node: ConfigNode): Json {
  switch (node.kind) {
    case "number":
    case "money":
      return Math.max(0, node.minimum ?? 0);
    case "flag":
      return false;
    case "choice":
      return node.enum?.[0] ?? "";
    case "list":
      return Array.from({ length: node.minItems ?? 0 }, () => emptyValue(node.items ?? {}));
    case "variants": {
      const [first] = layoutsOf(node);
      return first ? emptyOfLayout(first) : {};
    }
    case "group":
      return Object.fromEntries(partsOf(node).map(([name, part]) => [name, emptyValue(part)]));
    default:
      return "";
  }
}

const emptyOfLayout = ({ layout, node }: { layout: string; node: ConfigNode }): AssetConfig => ({
  layout,
  ...Object.fromEntries(partsOf(node).map(([name, part]) => [name, emptyValue(part)])),
});

/** The same with another layout. What has the same name and the same kind in both stays. */
export function withLayout(node: ConfigNode, value: Json | undefined, layout: string): Json {
  const next = layoutsOf(node).find((each) => each.layout === layout);
  if (!next) return value ?? {};
  const before = chosenLayout(node, value)?.node.properties ?? {};
  const known = asObject(value);
  const kept = partsOf(next.node).filter(
    ([name, part]) => name in known && before[name]?.kind === part.kind,
  );
  return {
    ...emptyOfLayout(next),
    ...Object.fromEntries(kept.map(([name]) => [name, known[name] as Json])),
  };
}

/** The first words in something, to tell it from the others while it is folded. */
export function summaryOf(node: ConfigNode, value: Json | undefined): string {
  if (node.kind === "line" || node.kind === "text") return String(value ?? "").trim();
  const parts = node.kind === "variants" ? chosenLayout(node, value)?.node : node;
  if (!parts || node.kind === "list") return "";
  const values = asObject(value);
  const all = partsOf(parts);
  // What stands above a title comes before it, and says little.
  const titles = all.filter(([name]) => name === "title" || name === "name");
  for (const [name, part] of [...titles, ...all]) {
    const words = part.kind === "line" || part.kind === "text" ? summaryOf(part, values[name]) : "";
    if (words) return words.split("\n")[0] ?? "";
  }
  return "";
}

export const partOf = (value: Json | undefined, name: string) => asObject(value)[name];
export const withPart = (value: Json | undefined, name: string, part: Json): Json => ({
  ...asObject(value),
  [name]: part,
});

/** What is long and simple needs no head of its own that folds it. */
export const isSimple = ({ kind }: ConfigNode) =>
  !["group", "variants", "list"].includes(kind ?? "");

/* --------------------------------------------------------------- what is wrong */

/** What to do about a problem, by its `code`. */
const advice: Record<string, Text> = {
  page_full: "Too much on page {page}. Shorten it.",
  too_wide: "A word is too long on page {page}.",
  too_many_lines: "Too long: {lines} lines, there is room for {max}.",
  no_picture: "This picture is gone, or is not a picture.",
  missing_facts: "This has to be on an invoice: {facts}",
  foreign_account: "This bank account is not yours: {account}",
  no_record: "Say what it belongs to first.",
  unrecognized_keys: "The template does not know this field any more.",
  invalid_format: "This does not fit here.",
};
const tooMuch: Record<string, Text> = {
  string: "At most {limit} characters.",
  array: "At most {limit} of them.",
  number: "At most {limit}.",
  int: "At most {limit}.",
};
const tooLittle: Record<string, Text> = {
  string: "At least {limit} characters.",
  array: "At least {limit} of them.",
  number: "At least {limit}.",
  int: "At least {limit}.",
};

export function describeProblem({ code = "", values = {}, message }: AssetProblem): string {
  const limits = code === "too_big" ? tooMuch : code === "too_small" ? tooLittle : undefined;
  const text = limits ? limits[String(values.origin)] : advice[code];
  if (text) return t(text, values);
  if (code.startsWith("invalid_")) return t("This does not fit here.");
  return translate(message);
}

/** Such as Slides › 3 › Title. */
export function nameOfPlace(schema: ConfigNode, path: Path, config?: Json): string {
  const names: string[] = [];
  let node: ConfigNode | undefined = schema;
  let value: Json | undefined = config;
  for (const step of path) {
    if (node?.kind === "variants") node = chosenLayout(node, value)?.node;
    if (typeof step === "number") {
      node = node?.items;
      names.push(String(step + 1));
      value = Array.isArray(value) ? value[step] : undefined;
    } else {
      node = node?.properties?.[step];
      if (!node) break;
      names.push(nameOfNode(node, step));
      value = partOf(value, step);
    }
  }
  return names.join(" › ");
}

export const isInside = (problem: AssetProblem, path: Path) =>
  path.every((step, index) => problem.path[index] === step);
export const isAt = (problem: AssetProblem, path: Path) =>
  problem.path.length === path.length && isInside(problem, path);

/* -------------------------------------------------------------------- addresses */

/** A new address for each version, so that a browser never shows an old one. */
/** The website has no server, and keeps its pictures elsewhere. */
let addressOf = (path: string) => `/api/${path}`;
export function setPictures(address: typeof addressOf) {
  addressOf = address;
}
export const previewOfAsset = ({ id, version }: Asset, about?: LocalEntity) =>
  addressOf(`assets/${id}/preview?v=${version}-${about?.version ?? 0}`);
export const previewOfRelease = (hash: string) => addressOf(`releases/${hash}/preview`);
export const previewInLibrary = ({ key }: Pick<LibraryEntry, "key">) =>
  addressOf(`library/${key}/preview`);
export const pdfOfAsset = (id: string) => `/api/assets/${id}/pdf?download`;
export const sourceOf = (hash: string) => `/api/releases/${hash}/source`;

/** What a new asset is called: what it is, and what it is about. */
export const titleOfNew = (template: string, about: LocalEntity | undefined) =>
  about && titleOf(about) ? `${titleOf(about)} – ${template}` : template;
