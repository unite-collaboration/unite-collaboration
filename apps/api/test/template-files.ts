import { readFileSync } from "node:fs";
import type { INestApplicationContext } from "@nestjs/common";
import { type Actor, assetSubjects } from "@unite/contracts";
import { pack } from "@unite/kit/engine";
import * as library from "../../../packages/kit/scripts/library.mjs";
import { ReleasesService } from "../src/assets/releases.service.js";

export type Files = Record<string, string | Uint8Array>;
export const zipOf = (files: Files) =>
  pack(
    Object.fromEntries(
      Object.entries(files).map(([path, content]) => [path, Buffer.from(content as string)]),
    ),
  ).zip;
const font = readFileSync(
  new URL("../../../packages/kit/library/plain/fonts/Inter-400Regular.ttf", import.meta.url),
);

/** A whole design system with one component, whose colour can be told from the outside. */
export const designFiles = ({ color = "#2255aa", component = "Paper" } = {}) => ({
  "font.ttf": font,
  "index.tsx": `
import regular from "./font.ttf";
import { defineDesignSystem, Page, Text } from "@unite/kit";
import type { ReactNode } from "react";
export const ${component} = ({ children }: { children: ReactNode }) => (
  <Page style={{ padding: 40, color: "${color}", fontSize: 12 }}>{children}</Page>
);
export default defineDesignSystem({
  name: "Test",
  description: "One sheet of paper",
  rules: ["Keep it short"],
  fonts: { Inter: [{ src: regular }] },
  components: { ${component}: "A page" },
  specimen: () => <${component}><Text>Paper</Text></${component}>,
});`,
});

const both = (text: string) => `{ en: "${text}", de: "${text}" }`;

/** A template with a title, a text and a picture, for tasks and projects or for whatever else is asked for. */
export const templateFiles = ({
  records = ["task", "project"],
  prints = "",
  word = "First",
  fields = "",
  body = "",
  before = "",
}: {
  records?: string[];
  prints?: string;
  word?: string;
  fields?: string;
  body?: string;
  before?: string;
} = {}) => ({
  "index.tsx": `
import { Paper } from "@unite/design";
import { defineTemplate, Image, image, line, Text, text, useAsset, z } from "@unite/kit";
${before}
export default defineTemplate({
  name: ${both("Note")},
  description: ${both("A short note")},
  records: ${JSON.stringify(records)},
  ${prints && `prints: "${prints}", needsRecord: true,`}
  config: z.strictObject({
    heading: line(${both("Heading")}, { max: 40 }),
    words: text(${both("Words")}, { max: 5000 }),
    picture: image(${both("Picture")}),
    ${fields}
  }),
  example: { heading: "Hello", words: "World", picture: "" },
  start: ({ record, today }) => ({ heading: (record?.title ?? "").slice(0, 40), words: "On " + today }),
  component: ({ config }) => {
    const { record, t } = useAsset();
    return (
      <Paper>
        <Text>${word} {config.heading}</Text>
        {config.words ? <Text>{config.words}</Text> : null}
        {config.picture ? <Image src={config.picture} style={{ width: 100, height: 100 }} /> : null}
        <Text>{record?.type ?? "none"}</Text>
        ${body}
      </Paper>
    );
  },
});`,
});

/** What a design system and a template need to exist, for tests about something else. */
export async function publishForAll({ app }: { app: INestApplicationContext }, actor: Actor) {
  const releases = app.get(ReleasesService);
  const design = await releases.publish(actor, "design_system", zipOf(designFiles()));
  const files = templateFiles({ records: [...assetSubjects] });
  const template = await releases.publish(actor, "template", zipOf(files), {
    designSystemId: design.id,
  });
  return {
    designSystem: { title: "Design system", release: design.release },
    template: { title: "Template", release: template.release, designSystemId: design.id },
    templateId: template.id,
    /** Another one, which draws the invoice or the proposal itself. */
    publishFor: async (prints: "invoice" | "proposal") =>
      (
        await releases.publish(
          actor,
          "template",
          zipOf(templateFiles({ records: [prints], prints })),
          { designSystemId: design.id },
        )
      ).id,
  };
}

/** One of the examples in `packages/kit/library`, published the way people do it with theirs. */
export async function publishExample(
  { app }: { app: INestApplicationContext },
  actor: Actor,
  design: string,
  name: string,
) {
  const releases = app.get(ReleasesService);
  const files = zipOf(library.designFiles(design));
  const { id: designSystemId } = await releases.publish(actor, "design_system", files);
  const template = zipOf(library.templateFiles(design, name));
  return (await releases.publish(actor, "template", template, { designSystemId })).id;
}
