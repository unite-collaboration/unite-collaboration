import { readFileSync } from "node:fs";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
  RELEASE_SYNC,
} from "quickjs-emscripten";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import * as kit from "../index.js";
import type { Described, Problem } from "../sandbox.js";
import type { Kind } from "./compiled.js";

/** The template cannot be run. The message is for whoever made it. */
export class TemplateError extends Error {}

const TIME_MS = 8_000;
const MEMORY = 256 * 1024 * 1024;
const STACK = 1024 * 1024;
const MAX_ANSWER = 24 * 1024 * 1024;

let bundle: string | undefined;
const sandboxCode = () => {
  bundle ??= readFileSync(new URL("../sandbox.bundle.js", import.meta.url), "utf8");
  return bundle;
};

const again = (part: string, module: object, all = "") => {
  const names = Object.keys(module).filter(
    (name) => /^[A-Za-z_$][\w$]*$/.test(name) && !["default", "module"].includes(name),
  );
  return `import { ${part} } from "unite:sandbox"; export const { ${names.join(", ")} } = ${part}; ${all}`;
};

/** What there is before React comes, and what there is no more once it is there. */
const BEFORE = `
  const nothing = () => {};
  globalThis.console = { log: nothing, info: nothing, warn: nothing, error: nothing, debug: nothing };
  globalThis.setTimeout = () => 0; globalThis.clearTimeout = nothing;
  globalThis.setImmediate = undefined; globalThis.queueMicrotask = nothing;`;
/** The same config has to give the same page, today and in ten years. */
const AFTER = `
  const Real = globalThis.Date;
  const none = () => { throw new Error("There is no clock here, because the same config has to give the same page for ever. Use a day field, or today in start"); };
  globalThis.Date = new Proxy(Real, {
    construct: (target, args) => (args.length ? new target(...args) : none()),
    apply: none,
    get: (target, name) => (name === "now" ? none : target[name]),
  });
  Object.defineProperty(Real.prototype, "constructor", { value: globalThis.Date });
  Math.random = () => { throw new Error("Nothing is random here, because the same config has to give the same page for ever"); };`;

export interface Program {
  kind: Kind;
  code: string;
  /** Of the design system a template is made with. */
  design?: string | undefined;
}

export type Answer = { value: unknown } | { problems: Problem[] };

/**
 * Runs code from strangers in a JavaScript machine of its own, made of WebAssembly. It has no network, no files, no clock and
 * no way to reach this process. All that comes out is one text, and even that is only believed after a look, see `paint.ts`.
 */
export async function runProgram({ kind, code, design }: Program, job: object): Promise<Answer> {
  // A new one each time, with an end to its memory that it cannot pass. What it has taken is given back with it.
  const wasmMemory = new WebAssembly.Memory({ initial: 256, maximum: (MEMORY * 1.5) / 65_536 });
  const engine = await newQuickJSWASMModuleFromVariant(newVariant(RELEASE_SYNC, { wasmMemory }));
  const runtime = engine.newRuntime();
  runtime.setMemoryLimit(MEMORY);
  runtime.setMaxStackSize(STACK);
  const end = performance.now() + TIME_MS;
  runtime.setInterruptHandler(() => performance.now() > end);
  const modules: Record<string, string> = {
    "unite:sandbox": sandboxCode(),
    "unite:after": AFTER,
    react: again("React", React, "export default React;"),
    "react/jsx-runtime": again("jsx", jsx),
    "@unite/kit": again("kit", kit),
    [kind === "template" ? "template" : "design"]: code,
    ...(design !== undefined && { "@unite/design": design }),
  };
  runtime.setModuleLoader((name) =>
    Object.hasOwn(modules, name)
      ? (modules[name] as string)
      : { error: new Error(`"${name}" cannot be imported`) },
  );
  const context = runtime.newContext();
  try {
    release(context, evaluate(context, BEFORE, "unite:before", "global"));
    const main = kind === "template" ? "template" : "design";
    release(
      context,
      evaluate(
        context,
        `import { run } from "unite:sandbox"; import "unite:after"; import * as main from "${main}"; globalThis.answer = (job) => run(job, main, "${kind}");`,
        "unite:start",
        "module",
      ),
    );
    const input = context.newString(JSON.stringify(job));
    const answer = context.getProp(context.global, "answer");
    const result = context.callFunction(answer, context.undefined, input);
    answer.dispose();
    input.dispose();
    if (result.error) throw toError(context, result.error, end);
    const text = context.typeof(result.value) === "string" ? context.getString(result.value) : "";
    result.value.dispose();
    if (!text || text.length > MAX_ANSWER) throw new TemplateError("It makes too much at once");
    const said = parse(text);
    if (typeof said.error === "string") throw new TemplateError(said.error);
    if (Array.isArray(said.problems))
      return { problems: said.problems.slice(0, 100).filter(Boolean).map(cleanProblem) };
    return { value: said.value };
  } finally {
    // After it has run out of memory, giving things back can fail as well. The process ends soon anyway.
    try {
      context.dispose();
      runtime.dispose();
    } catch {}
  }
}

/** The code in there may have changed how it is written. */
function parse(text: string) {
  try {
    const said: unknown = JSON.parse(text);
    if (said && typeof said === "object")
      return said as { value?: unknown; problems?: Problem[]; error?: string };
  } catch {}
  throw new TemplateError("Nothing that can be used came out of it");
}

const cleanProblem = ({ path, message, code, values }: Problem): Problem => ({
  path: (Array.isArray(path) ? path : [])
    .slice(0, 20)
    .map((part) => (typeof part === "number" ? part : String(part).slice(0, 200))),
  message: String(message).slice(0, 500),
  ...(typeof code === "string" && { code: code.slice(0, 40) }),
  ...(values &&
    typeof values === "object" && {
      values: Object.fromEntries(
        Object.entries(values)
          .slice(0, 5)
          .map(([name, value]) => [
            name.slice(0, 40),
            typeof value === "number" ? value : String(value).slice(0, 200),
          ]),
      ),
    }),
});

const release = (_context: QuickJSContext, handle: QuickJSHandle) => handle.dispose();

function evaluate(context: QuickJSContext, code: string, name: string, type: "global" | "module") {
  const result = context.evalCode(code, name, { type });
  if (result.error) throw toError(context, result.error);
  return result.value;
}

function toError(context: QuickJSContext, handle: QuickJSHandle, end = 0) {
  const error = context.dump(handle) as
    | { name?: string; message?: string; stack?: string }
    | string;
  handle.dispose();
  const message = typeof error === "string" ? error : (error?.message ?? "It cannot be run");
  if (/^interrupted$/.test(message) || (end && performance.now() > end))
    return new TemplateError(`It took longer than ${TIME_MS / 1000} seconds`);
  if (/out of memory/.test(message)) return new TemplateError("It needs too much memory");
  const missing = /Could not find export '([^']+)' in module '([^']+)'/.exec(message);
  if (missing) return new TemplateError(`${missing[2]} has no ${missing[1]}`);
  const stack = typeof error === "string" ? "" : (error?.stack ?? "");
  const line = stack.split("\n").find((each) => /template|design/.test(each));
  return new TemplateError(`${message}${line ? ` (${line.trim()})` : ""}`.slice(0, 2_000));
}

export type { Described };
