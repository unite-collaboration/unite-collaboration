import type {
  Actor,
  CreateData,
  Entity,
  EntityType,
  PdfPages,
  TemplateManifest,
} from "@unite/contracts";
import { setPictures } from "@/lib/assets";
import drawn from "./assets/drawn.json";

/* Assets and templates of the demo. Nobody can draw here, so `scripts/assets.mjs` has done it before. */

const pictures = import.meta.glob<string>("./assets/*.webp", {
  query: "?url",
  import: "default",
  eager: true,
});
const picture = (name: string) => pictures[`./assets/${name}.webp`] ?? "";
/** What the pages of an asset are called, by its id. */
const names = new Map<string, string>();

setPictures((path) => {
  const [section, id = ""] = path.split("/");
  return picture(section === "assets" ? `${names.get(id)}-0` : id);
});

type Add = <T extends EntityType>(type: T, data: CreateData<T>, more?: { by?: Actor }) => string;

export function addAssets(
  add: Add,
  {
    finalOn,
    by,
    ...subjects
  }: Record<"programme" | "interview" | "season" | "ida" | "finalOn", string> & { by: Actor },
) {
  const designs = new Map(
    drawn.designs.map(({ key, name, description, hash }) => [
      key,
      { id: add("design_system", { title: name, description, release: hash }), hash },
    ]),
  );
  const templates = new Map(
    drawn.templates.map(({ key, design, title, description, hash, records, prints }) => {
      const data = {
        title,
        description,
        designSystemId: designs.get(design)?.id ?? "",
        release: hash,
        recordTypes: records,
        prints,
      } as CreateData<"template">;
      return [key, { id: add("template", data), hash, design }];
    }),
  );
  for (const { name, template, title, about, config } of drawn.made) {
    const made = templates.get(template);
    if (!made) continue;
    const data = {
      title,
      templateId: made.id,
      aboutId: about ? subjects[about as keyof typeof subjects] : null,
      config,
      status: "final",
      finalOn,
      templateRelease: made.hash,
      designRelease: designs.get(made.design)?.hash ?? "",
    } as unknown as CreateData<"asset">;
    const id = add("asset", data, { by });
    names.set(id, name);
  }
  return [...names.keys()][0] ?? "";
}

export const manifestOf = (hash: string) =>
  (drawn.manifests as Record<string, unknown>)[hash] as TemplateManifest | undefined;

/** Only as they were finished: what somebody changes needs a server. */
export async function pagesOf(asset: Entity<"asset"> | undefined): Promise<PdfPages | undefined> {
  const made = drawn.made.find(({ name }) => asset && name === names.get(asset.id));
  if (!asset || !made || JSON.stringify(asset.data.config) !== JSON.stringify(made.config))
    return undefined;
  const pages = Array.from({ length: made.pages }, async (_, index) => {
    const bytes = await (await fetch(picture(`${made.name}-${index}`))).arrayBuffer();
    return btoa(Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join(""));
  });
  return { name: `${asset.data.title}.pdf`, pages: await Promise.all(pages) };
}
