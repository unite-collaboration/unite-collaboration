import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type AssetProblem,
  datesSchema,
  type Entity,
  type EntityDataByType,
  entityDefinitions,
  laterOriginSchema,
  type Mutation,
  mergeConfig,
  originSchema,
} from "@unite/contracts";
import { type Files, pack, unpack } from "@unite/kit/engine";
import { libraryGuide } from "@unite/kit/library";
import { z } from "zod";
import { AssetsService, UnfitError } from "../assets/assets.service.js";
import { BusyError, RefusedError } from "../assets/drawing.service.js";
import { LibraryService } from "../assets/library.service.js";
import { ReleasesService } from "../assets/releases.service.js";
import { PagesService } from "../invoices/pages.service.js";
import { PresenceService } from "../live/presence.service.js";
import { publicUrl } from "../public-url.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { failure, json, splitFields } from "./answers.js";

/** What an agent can look at in one go. */
const MAX_PICTURES = 6;
const MAX_SOURCE = 120_000;

const id = z.uuid();
const config = z
  .record(z.string(), z.json())
  .describe(
    "What the template is filled in with, by its schema (see get_template). Only the fields you name change, each as a whole: a list is replaced, not added to. Null takes a field out. Pictures are ids of files.",
  );
const files = z
  .array(
    z.strictObject({
      path: z.string().min(1).max(200).describe("Such as index.tsx or fonts/serif.ttf"),
      text: z.string().optional(),
      base64: z.base64().optional(),
    }),
  )
  .min(1)
  .max(100)
  .describe(
    "All files, with an index.tsx at the top. For large ones, such as fonts, send a ZIP instead: see create_upload with purpose template or design_system.",
  );
const isSource = z
  .boolean()
  .optional()
  .describe("Also its code, to learn from it or to make a new release");

/** Templates, design systems and assets: what agents need besides what all records have. */
@Injectable()
export class AssetToolsService {
  constructor(
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly presence: PresenceService,
    private readonly assets: AssetsService,
    private readonly releases: ReleasesService,
    private readonly library: LibraryService,
    private readonly pages: PagesService,
  ) {}

  addTools(server: McpServer, actor: Actor) {
    this.addReading(server, actor);
    this.addMaking(server, actor);
    this.addPublishing(server, actor);
  }

  private addReading(server: McpServer, actor: Actor) {
    server.registerTool(
      "get_template",
      {
        description:
          "What a template takes: the JSON schema of its config, an example, the types of records it can be about, and what its design system says about words and pictures. Read it before you fill in an asset. find with type template lists all, and find_in_library those that come with unite.",
        inputSchema: { id, source: isSource },
        annotations: { readOnlyHint: true },
      },
      ({ id, source }) =>
        this.answer(async () => {
          const found = await this.entities.get(actor, id);
          if (found?.type !== "template") return failure("The template does not exist");
          const { designSystemId, release, title } = found.data as EntityDataByType["template"];
          const { manifest } = await this.releases.template(release);
          return json({
            id,
            title,
            designSystemId,
            ...manifest,
            ...(source && (await this.sourceOf(release))),
          });
        }),
    );
    server.registerTool(
      "get_design_system",
      {
        description:
          "The rules and the components of a design system, for whoever makes a template with it. With source, its code says what each component takes.",
        inputSchema: { id, source: isSource },
        annotations: { readOnlyHint: true },
      },
      ({ id, source }) =>
        this.answer(async () => {
          const found = await this.entities.get(actor, id);
          if (found?.type !== "design_system") return failure("The design system does not exist");
          const { release, title } = found.data as EntityDataByType["design_system"];
          const { manifest } = await this.releases.design(release);
          return json({ id, title, ...manifest, ...(source && (await this.sourceOf(release))) });
        }),
    );
    server.registerTool(
      "template_guide",
      {
        description:
          "How to make a template or a design system, with an example and the types of everything that @unite/kit has. Read it before you write one.",
        inputSchema: {},
        annotations: { readOnlyHint: true },
      },
      async () => ({ content: [{ type: "text" as const, text: await libraryGuide() }] }),
    );
    server.registerTool(
      "find_in_library",
      {
        description:
          "The templates that come with unite: invitations, decks, contracts, minutes, cards and more. Those with a templateId are here already, the others can be added with add_from_library.",
        inputSchema: {},
        annotations: { readOnlyHint: true },
      },
      async () =>
        json(
          (await this.library.list()).map(({ name, description, ...entry }) => ({
            ...entry,
            name: name.en,
            description: description.en,
          })),
        ),
    );
    server.registerTool(
      "look_at_asset",
      {
        description: `See an asset the way people get it: up to ${MAX_PICTURES} pages as pictures, and what does not fit yet. Do this after you have filled one in. It has to look right, not only be valid.`,
        inputSchema: { id, page: z.int().positive().default(1).describe("The first one to show") },
        annotations: { readOnlyHint: true },
      },
      ({ id, page }) =>
        this.answer(async () => {
          const drawn = await this.assets.draw(actor, id);
          if (!drawn) return failure("The asset does not exist");
          this.presence.touchAgent(actor, { entityId: id, field: null, activity: "viewing" });
          const all = drawn.content ? await this.pages.draw(drawn.content) : [];
          const shown = all.slice(page - 1, page - 1 + MAX_PICTURES);
          const { content } = json({ pages: all.length, from: page, ...said(drawn.problems) });
          return {
            content: [
              ...content,
              ...shown.map((data) => ({ type: "image" as const, data, mimeType: "image/webp" })),
            ],
          };
        }),
    );
  }

  private addMaking(server: McpServer, actor: Actor) {
    const { templateId, title, aboutId } = entityDefinitions.asset.create.shape;
    server.registerTool(
      "create_asset",
      {
        description:
          "Make something out of a template, such as an invitation, a deck, a contract or minutes. It starts with what follows from the record it is about, so give only what should be different: first create it without config, then see what is there and improve it with update_asset. problems says what is still missing or too long. Shorten the words then: nothing is ever made smaller or cut.",
        inputSchema: {
          templateId,
          title: title.optional().describe("If left out, that of the record or the template"),
          aboutId: aboutId.describe("The record it is about: see records in get_template"),
          config: config.optional(),
          ...datesSchema.shape,
          ...originSchema.shape,
        },
      },
      (input) =>
        this.answer(async () => {
          const { data, ...rest } = splitFields(input);
          const given = data as Partial<EntityDataByType["asset"]> & { templateId: string };
          const about = given.aboutId ?? null;
          const start = await this.assets.start(actor, given.templateId, about);
          const entityId = randomUUID();
          const change = {
            id: randomUUID(),
            op: "create",
            type: "asset",
            entityId,
            data: {
              ...given,
              title: given.title ?? (await this.titleFor(actor, given.templateId, about)),
              config: mergeConfig(start, given.config ?? {}),
            },
            ...rest,
          } as Mutation;
          return this.write(actor, change, entityId);
        }),
    );
    server.registerTool(
      "update_asset",
      {
        description:
          "Change an asset that is a draft. The answer says under problems what does not fit yet. One that is final cannot change any more: make another one from the same template instead.",
        inputSchema: {
          id,
          title: title.optional(),
          aboutId: aboutId.optional(),
          status: z.literal("draft").optional().describe("Only if it was made final by mistake"),
          config: config.optional(),
          ...datesSchema.shape,
          ...laterOriginSchema.shape,
        },
      },
      ({ id: entityId, ...input }) =>
        this.answer(async () => {
          const change = {
            id: randomUUID(),
            op: "update",
            type: "asset",
            entityId,
            ...splitFields(input),
          } as Mutation;
          return this.write(actor, change, entityId);
        }),
    );
    server.registerTool(
      "refresh_asset",
      {
        description:
          "Take over the latest release of the template and the design system. Assets never change by themselves when a template does.",
        inputSchema: { id },
      },
      ({ id }) =>
        this.answer(async () => {
          await this.assets.refresh(actor, id);
          return this.show(actor, id);
        }),
    );
    server.registerTool(
      "finalize_asset",
      {
        description:
          "Make an asset final: its PDF is kept as it is now, with the day, and cannot change any more. Only if everything fits. Do it once people pass it on or ask for it, so that they know later what they gave to whom. unite sends nothing itself. create_download gives you the PDF, also of a draft.",
        inputSchema: { id },
      },
      ({ id }) =>
        this.answer(async () => {
          await this.assets.finalize(actor, id);
          return this.show(actor, id);
        }),
    );
    server.registerTool(
      "add_from_library",
      {
        description: "Add a template that comes with unite, by its key from find_in_library.",
        inputSchema: { key: z.string().max(120) },
      },
      ({ key }) => this.answer(async () => json(await this.library.take(actor, key))),
    );
  }

  private addPublishing(server: McpServer, actor: Actor) {
    server.registerTool(
      "publish_template",
      {
        description:
          "Upload the code of a template: a new one, or with id a new release of one that exists. It is checked and drawn once with its example, and the answer says what is wrong. Read template_guide and get_design_system first, and look at a similar one with get_template and source.",
        inputSchema: {
          files,
          id: id.optional().describe("The template this is a new release of"),
          designSystemId: id
            .optional()
            .describe("What it belongs to, for good. Only for a new one"),
        },
      },
      ({ files, id: entityId, designSystemId }) =>
        this.answer(async () =>
          json(
            await this.releases.publish(actor, "template", zipOf(files), {
              entityId,
              designSystemId,
            }),
          ),
        ),
    );
    server.registerTool(
      "publish_design_system",
      {
        description:
          "Upload the code of a design system: a new one, or with id a new release. All of its templates have to work with it.",
        inputSchema: { files, id: id.optional() },
      },
      ({ files, id: entityId }) =>
        this.answer(async () =>
          json(await this.releases.publish(actor, "design_system", zipOf(files), { entityId })),
        ),
    );
  }

  /** What `get` says about these besides their fields. */
  async describe(actor: Actor, { id, type, data }: Entity) {
    if (type === "template" || type === "design_system")
      return { next: `get_${type} says what it takes` };
    if (type !== "asset") return {};
    const { templateId, status, templateRelease, designRelease } =
      data as EntityDataByType["asset"];
    const drawn = await this.assets.draw(actor, id);
    const problems = drawn?.problems ?? [];
    const template = templateId && (await this.entities.get(actor, templateId));
    const latest = (template || undefined)?.data as EntityDataByType["template"] | undefined;
    const design =
      latest?.designSystemId && (await this.entities.get(actor, latest.designSystemId));
    const isOutdated =
      status === "draft" &&
      ((latest && latest.release !== templateRelease) ||
        (design && (design.data as EntityDataByType["design_system"]).release !== designRelease));
    return {
      ...said(problems),
      ...(isOutdated && { hasNewerTemplate: "Take it over with refresh_asset if people want it" }),
      ...(!problems.length && { pdf: `${publicUrl().origin}/api/assets/${id}/pdf` }),
    };
  }

  private async titleFor(actor: Actor, templateId: string, aboutId: string | null) {
    const [template, about] = await Promise.all([
      this.entities.get(actor, templateId),
      aboutId ? this.entities.get(actor, aboutId) : undefined,
    ]);
    const nameOf = (entity?: Entity) => {
      const { data } = entity ?? {};
      if (!data) return "";
      return "title" in data ? data.title : "name" in data ? (data.name ?? "") : "";
    };
    return [nameOf(template), nameOf(about)].filter(Boolean).join(": ").slice(0, 200) || "Asset";
  }

  private async sourceOf(release: string) {
    const found = await this.releases.source(release);
    if (!found) return {};
    const source: Record<string, string> = {};
    let length = 0;
    for (const [path, bytes] of Object.entries(unpack(found.source))) {
      const isText = /\.(tsx?|jsx?|json|svg|md)$/.test(path);
      const text = isText ? Buffer.from(bytes).toString() : `(${bytes.length} bytes)`;
      length += text.length;
      source[path] = length > MAX_SOURCE ? "(left out, because it is too long)" : text;
    }
    return { source };
  }

  private async write(actor: Actor, change: Mutation, entityId: string) {
    const [result] = await this.sync.push(actor.id, [change]);
    if (result?.status !== "applied") return failure(result?.reason ?? "Nothing was written");
    this.presence.touchAgent(actor, { entityId, field: null, activity: "editing" });
    return this.show(actor, entityId);
  }

  private async show(actor: Actor, id: string) {
    const found = await this.entities.get(actor, id);
    if (!found) return failure("The record does not exist");
    return json({ ...found, ...(await this.describe(actor, found)) });
  }

  private async answer<T>(work: () => Promise<T>): Promise<T | ReturnType<typeof failure>> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof UnfitError)
        return failure(`There is something to put right first:\n${error.message}`);
      if (error instanceof RefusedError || error instanceof BusyError)
        return failure(error.message);
      throw error;
    }
  }
}

const said = (problems: AssetProblem[]) =>
  problems.length > 0 && {
    problems: problems.map(({ path, message }) => ({ field: path.join("."), message })),
  };

function zipOf(given: z.infer<typeof files>) {
  const all: Files = {};
  for (const { path, text, base64 } of given) {
    if ((text === undefined) === (base64 === undefined))
      throw new RefusedError(`${path} needs either text or base64`);
    all[path] = Buffer.from(text ?? base64 ?? "", text === undefined ? "base64" : "utf8");
  }
  return pack(all).zip;
}
