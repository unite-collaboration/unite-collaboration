import React, { type ComponentType, createElement, type ReactNode } from "react";
import * as jsx from "react/jsx-runtime";
import Reconciler from "react-reconciler";
import { DefaultEventPriority, NoEventPriority } from "react-reconciler/constants.js";
import type { DesignSystem, Template } from "./define.js";
import { z } from "./fields.js";
import * as kit from "./index.js";
import type { Context } from "./source.js";

/*
 * What runs inside of the machine, together with a template and its design system. It is bundled into one file, see
 * `scripts/build.mjs`. Everything that goes in or out is JSON.
 */

export { jsx, kit, React };

export type Described =
  { type: string; props: Record<string, unknown>; children: Described[] } | string;
interface Root {
  children: Described[];
}

const nothing = () => {};
let priority = NoEventPriority;

/** React does its usual work, and what comes out is a plain tree instead of a page in a browser. */
const reconciler = Reconciler({
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: true,
  noTimeout: -1,
  createInstance: (type: string, { children: _, ...props }: Record<string, unknown>) => ({
    type,
    props,
    children: [],
  }),
  createTextInstance: (text: string) => ({ text }),
  appendInitialChild: (parent: Root, child: Described) => parent.children.push(child),
  appendChild: (parent: Root, child: Described) => parent.children.push(child),
  appendChildToContainer: (root: Root, child: Described) => root.children.push(child),
  finalizeInitialChildren: () => false,
  shouldSetTextContent: () => false,
  getRootHostContext: () => ({}),
  getChildHostContext: (context: object) => context,
  getPublicInstance: (instance: object) => instance,
  prepareForCommit: () => null,
  clearContainer: (root: Root) => {
    root.children = [];
  },
  setCurrentUpdatePriority: (next: number) => {
    priority = next;
  },
  getCurrentUpdatePriority: () => priority,
  resolveUpdatePriority: () => priority || DefaultEventPriority,
  maySuspendCommit: () => false,
  shouldAttemptEagerTransition: () => false,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  NotPendingTransition: null,
  HostTransitionContext: React.createContext(null),
  ...Object.fromEntries(
    "resetAfterCommit preparePortalMount scheduleTimeout cancelTimeout detachDeletedInstance removeChild removeChildFromContainer insertBefore insertInContainerBefore commitUpdate commitTextUpdate commitMount getInstanceFromNode beforeActiveInstanceBlur afterActiveInstanceBlur prepareScopeUpdate getInstanceFromScope trackSchedulerEvent requestPostPaintCallback resetFormInstance preloadInstance startSuspendingCommit suspendInstance waitForCommitToBeReady"
      .split(" ")
      .map((name) => [name, nothing]),
  ),
  // The types want all of what a page in a browser needs.
} as unknown as Parameters<typeof Reconciler>[0]);

function describe(element: ReactNode): Described[] {
  const root: Root = { children: [] };
  const errors: unknown[] = [];
  const note = (error: unknown) => errors.push(error);
  const container = reconciler.createContainer(
    root,
    0,
    null,
    false,
    null,
    "",
    note,
    note,
    nothing,
    nothing,
    null,
  );
  const { updateContainerSync, flushSyncWork } = reconciler as unknown as {
    updateContainerSync(...args: unknown[]): void;
    flushSyncWork(): void;
  };
  updateContainerSync(element, container, null, null);
  flushSyncWork();
  if (errors.length) throw errors[0];
  return root.children;
}

export interface Problem {
  /** Where in the config, such as `["slides", 3, "title"]`. */
  path: (string | number)[];
  /** In English, for agents and for whoever makes a template. */
  message: string;
  /** What kind of problem it is, so that unite can say it in the language of the person. */
  code?: string;
  values?: Record<string, string | number>;
}

const pathOf = (path: readonly PropertyKey[]) =>
  path.map((part) => (typeof part === "number" ? part : String(part)));

function toProblem(issue: z.core.$ZodIssue): Problem {
  const { path, message, code } = issue;
  const limit = "maximum" in issue ? issue.maximum : "minimum" in issue ? issue.minimum : undefined;
  const origin = "origin" in issue ? String(issue.origin) : undefined;
  return {
    path: pathOf(path),
    message,
    ...(code && { code }),
    values: { ...(limit !== undefined && { limit: Number(limit) }), ...(origin && { origin }) },
  };
}

type Job =
  | { task: "read" }
  | { task: "draw"; config: object | null; context: Context }
  | { task: "start"; context: Context & { today: string } };

const within = (context: Context, element: ReactNode) =>
  createElement(kit.AssetProvider, { value: context }, element);

/** What is wrong is said in words that lead to the mistake, for people and agents. */
class Wrong extends Error {}

function readTemplate(template: Template) {
  if (!template || typeof template !== "object" || typeof template.component !== "function")
    throw new Wrong("index.tsx needs a default export made with defineTemplate");
  const { records, needsRecord = false, prints, config, example } = template;
  if (!(config instanceof z.ZodObject)) throw new Wrong("config has to be z.strictObject({ … })");
  const schema = z.toJSONSchema(config, { io: "input", unrepresentable: "throw" });
  if (schema.additionalProperties !== false)
    throw new Wrong(
      "config has to be strict, so that nothing in it is ignored: use z.strictObject({ … })",
    );
  if (!Array.isArray(records) || records.some((type) => !kit.recordTypes.includes(type)))
    throw new Wrong(`records has to be a list of: ${kit.recordTypes.join(", ")}`);
  if (needsRecord && !records.length) throw new Wrong("needsRecord makes no sense without records");
  if (prints !== undefined && (records.length !== 1 || records[0] !== prints || !needsRecord))
    throw new Wrong(`What prints the ${prints} needs records: ["${prints}"] and needsRecord: true`);
  return {
    name: label(template.name, "name", 80),
    description: label(template.description, "description", 300),
    records: [...new Set(records)],
    needsRecord,
    ...(prints && { prints }),
    schema,
    example,
  };
}

function label(value: unknown, field: string, max: number) {
  const { en, de } =
    typeof value === "string"
      ? { en: value, de: value }
      : ((value ?? {}) as { en?: unknown; de?: unknown });
  if (
    typeof en !== "string" ||
    typeof de !== "string" ||
    !en.trim() ||
    !de.trim() ||
    Math.max(en.length, de.length) > max
  )
    throw new Wrong(`${field} has to be a text of up to ${max} letters, or { en, de }`);
  return { en, de };
}

function readDesign(design: DesignSystem, module: Record<string, unknown>) {
  if (!design || typeof design !== "object" || typeof design.specimen !== "function")
    throw new Wrong("index.tsx needs a default export made with defineDesignSystem");
  const { rules, fonts, components } = design;
  if (
    !Array.isArray(rules) ||
    !rules.length ||
    rules.some((rule) => typeof rule !== "string" || rule.length > 500)
  )
    throw new Wrong("rules has to be a list of sentences, each up to 500 letters");
  if (!fonts || !Object.keys(fonts).length) throw new Wrong("fonts needs at least one font");
  const exported = Object.keys(module).filter(
    (name) => /^[A-Z]/.test(name) && typeof module[name] === "function",
  );
  const described = Object.keys(components ?? {});
  const silent = exported.filter((name) => !described.includes(name));
  if (silent.length)
    throw new Wrong(`components has to say what these are for: ${silent.join(", ")}`);
  const missing = described.filter((name) => !exported.includes(name));
  if (missing.length)
    throw new Wrong(`components describes what the file does not export: ${missing.join(", ")}`);
  return {
    name: label(design.name, "name", 80).en,
    description: label(design.description, "description", 300).en,
    rules,
    fonts,
    components: Object.fromEntries(
      described.map((name) => [name, label(components[name], `components.${name}`, 300).en]),
    ),
    exports: Object.keys(module).filter((name) => name !== "default"),
  };
}

/** Does one job, and always answers. */
export function run(
  input: string,
  module: Record<string, unknown>,
  kind: "template" | "design_system",
): string {
  try {
    const job = JSON.parse(input) as Job;
    const main = module.default as never;
    if (job.task === "read") {
      return JSON.stringify({
        value: kind === "template" ? readTemplate(main) : readDesign(main, module),
      });
    }
    if (kind === "design_system") {
      if (job.task !== "draw") throw new Wrong("Only a template can start something");
      const { specimen } = main as DesignSystem;
      return JSON.stringify({
        value: describe(within(job.context, createElement(specimen, job.context))),
      });
    }
    const template = main as Template;
    const begin = () =>
      typeof template.start === "function"
        ? template.start({ today: "", ...job.context })
        : template.start;
    if (job.task === "start") {
      return JSON.stringify({ value: { ...missingOf(template), ...begin() } });
    }
    // What a newer release has added is empty until somebody fills it in.
    const parsed = template.config.safeParse({
      ...missingOf(template),
      ...(job.config ?? begin()),
    });
    if (!parsed.success) {
      const problems = parsed.error.issues.map(toProblem);
      return JSON.stringify({ problems });
    }
    if (template.needsRecord && !job.context.record) {
      return JSON.stringify({
        problems: [
          { path: [], message: "This template needs a record it is about", code: "no_record" },
        ],
      });
    }
    const component = template.component as ComponentType<Context & { config: unknown }>;
    return JSON.stringify({
      value: describe(
        within(job.context, createElement(component, { ...job.context, config: parsed.data })),
      ),
    });
  } catch (error) {
    const isKnown = error instanceof Error;
    const stack = isKnown && !(error instanceof Wrong) ? placeOf(error.stack) : "";
    return JSON.stringify({
      error: (isKnown ? `${error.message}${stack}` : String(error)).slice(0, 2_000),
    });
  }
}

/** Only the lines that are about the files of the author. */
function placeOf(stack = "") {
  const lines = stack.split("\n").filter((line) => /template|design/.test(line));
  return lines.length ? `\n${lines.slice(0, 5).join("\n")}` : "";
}

/** What has no other start is empty where that is allowed, so that people see all fields and what is still missing. */
function missingOf({ config }: Template) {
  const empty: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(config.shape)) {
    for (const value of ["", [], false]) {
      const parsed = z.safeParse(field, value);
      if (!parsed.success) continue;
      if (z.safeParse(field, undefined).success) break;
      empty[name] = value;
      break;
    }
  }
  return empty;
}
