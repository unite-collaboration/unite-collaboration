/**
 * Opens what somebody has uploaded: puts the files of a template or a design system together, and turns pictures into ones
 * that can be drawn. Nothing of the code is run here, only read. A process of its own, because the files are from strangers.
 *
 * No relative imports, see `Helper`.
 */
import { compile, toPicture } from "@unite/kit/compile";
import { freeze, type Kind, PackageError, pack, unpack } from "@unite/kit/engine";

export type PrepareJob =
  { task: "compile"; kind: Kind; zip: Uint8Array } | { task: "picture"; bytes: Uint8Array };

process.on("message", async (job: PrepareJob) => {
  try {
    process.send?.({ ok: true, value: await run(job) });
  } catch (error) {
    // Only what is meant for whoever has uploaded it. Everything else is a mistake of unite.
    if (error instanceof PackageError)
      process.send?.({ ok: true, value: { refused: error.message } });
    else
      process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());

async function run(job: PrepareJob) {
  if (job.task === "picture") return { picture: await toPicture(job.bytes, "The picture") };
  const files = unpack(job.zip);
  const compiled = await compile(job.kind, files);
  // Always the same bytes for the same files, whoever has packed them.
  return { ...pack(files), compiled, frozen: freeze(compiled) };
}
