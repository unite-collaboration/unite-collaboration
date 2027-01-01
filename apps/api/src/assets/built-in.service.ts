import { Injectable } from "@nestjs/common";
import { libraryIndex, libraryRelease } from "@unite/kit/library";
import type { release } from "../database/schema.js";
import type { Look } from "./look.js";
import { ReleasesService } from "./releases.service.js";

/**
 * How an invoice and a proposal look as long as nobody has chosen a template, or if the chosen one leaves something out. It is
 * no template anybody sees: a workspace starts without any, and people make their own.
 */
@Injectable()
export class BuiltInService {
  constructor(private readonly releases: ReleasesService) {}

  async lookOf(type: "invoice" | "proposal"): Promise<Look> {
    const { designs, templates } = await libraryIndex();
    const key = `plain/${type}`;
    const template = templates.find((each) => each.key === key);
    const design = designs.find((each) => each.key === template?.design);
    if (!template || !design) throw new Error(`${key} was not built`);
    await this.ensure("design_system", design.hash);
    await this.ensure("template", template.hash, design.hash);
    return { templateRelease: template.hash, designRelease: design.hash, config: null };
  }

  /** Puts it into the database, if it is not there yet. */
  private async ensure(kind: "template" | "design_system", hash: string, designHash?: string) {
    if (await this.releases.manifestOf(hash)) return;
    const content = await libraryRelease(hash);
    await this.releases.add({
      ...content,
      manifest: content.manifest as (typeof release.$inferInsert)["manifest"],
      hash,
      kind,
      designHash: designHash ?? null,
    });
  }
}
