/*
 * Turns what somebody has uploaded into pages: `compile` makes one file of it, `runProgram` runs that in a machine of its
 * own, `paint` draws what comes out, and `toLasting` makes a file for the archive of it. `draw` does the middle two.
 * `compile` is apart from the others (`@unite/kit/compile`): it needs programs that the process in which code is run may not start.
 */
export { sampleContext, sampleRecord } from "../samples.js";
export type { Problem } from "../sandbox.js";
export * from "./compiled.js";
export * from "./draw.js";
export * from "./lasting.js";
export { TemplateError } from "./machine.js";
export * from "./pack.js";
export type { Painted } from "./paint.js";
