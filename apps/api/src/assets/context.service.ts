import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type AssetConfig,
  type AssetSubject,
  cleanVatId,
  comparePositions,
  describeData,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  type FileContent,
  hasBody,
  type Json,
  SETTINGS_ID,
  settingsDefaults,
} from "@unite/contracts";
import type { Block, Context, PersonInfo, RecordInfo, TaskInfo } from "@unite/kit";
import { ActorsService } from "../actors/actors.service.js";
import { DocumentsService } from "../documents/documents.service.js";
import { FilesService } from "../files/files.service.js";
import type { PrintedInvoice } from "../invoices/texts.js";
import { pageUrl } from "../public-url.js";
import { EntitiesService } from "../sync/entities.service.js";
import type { PrintedProposal } from "../sync/printed-proposal.js";
import { invoiceContentOf, linesOf, proposalContentOf, sellerOf } from "./content.js";
import { DrawingService, RefusedError } from "./drawing.service.js";
import { languageOfCountry, languageOfText } from "./language.js";
import { PrintedService } from "./printed.service.js";

type Language = "de" | "en";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE = /\/api\/files\/([0-9a-f-]{36})\/content/;
/** What a template gets to see of what hangs on a record. */
const MAX_RELATED = 200;
const MAX_PICTURES = 100;
const MAX_PICTURE_BYTES = 40 * 1024 * 1024;

/** In the address of its page. */
const plural: Record<AssetSubject, string> = {
  company: "companies",
  contact: "contacts",
  opportunity: "opportunities",
  project: "projects",
  task: "tasks",
  document: "documents",
  meeting: "meetings",
  proposal: "proposals",
  invoice: "invoices",
  income: "income",
  expense: "expenses",
  goal: "goals",
  idea: "ideas",
  feedback: "feedback",
};

/** Puts together what a template gets to know: the own company, and everything about one record. */
@Injectable()
export class ContextService {
  constructor(
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
    private readonly actors: ActorsService,
    private readonly files: FilesService,
    private readonly drawing: DrawingService,
    private readonly printed: PrintedService,
  ) {}

  /** What the own company says about itself, with the language it is most likely written in. */
  private async settings(reader: Actor) {
    const found = (await this.entities.get(reader, SETTINGS_ID)) as Entity<"settings"> | undefined;
    return found?.data ?? settingsDefaults;
  }

  async of(
    reader: Actor,
    aboutId: string | null,
    given?: Language,
  ): Promise<Context & { today?: string }> {
    const about = aboutId ? await this.entities.get(reader, aboutId) : undefined;
    if (about?.type === "invoice") {
      const printed = await this.printed.invoice(reader, about.id);
      if (printed) return this.ofInvoice(reader, about.id, printed, given);
    }
    if (about?.type === "proposal") {
      const printed = await this.printed.proposal(reader, about.id);
      if (printed) return this.ofProposal(reader, about.id, printed, given);
    }
    const own = await this.settings(reader);
    const language =
      given ??
      (about && languageOfText(await this.wordsOf(about))) ??
      languageOfCountry(own.companyCountry);
    const seller = sellerOf(
      {
        name: own.companyName,
        address: own.companyAddress,
        country: own.companyCountry,
        vatId: cleanVatId(own.vatId),
        email: own.invoiceEmail,
        taxNumber: own.taxNumber,
        registerNumber: own.registerNumber,
        registerCourt: own.registerCourt,
        iban: own.iban,
        bic: own.bic,
        phone: own.phone,
        website: own.website,
      },
      language,
    );
    return {
      own: seller,
      language,
      record: about ? await this.record(reader, about, seller.country, language) : null,
    };
  }

  /** What somebody has written in a record, to tell in which language. */
  private async wordsOf({ id, type, data }: Entity) {
    const blocks = hasBody(type) ? await this.documents.blocksOf(type, id) : [];
    const found = JSON.stringify(blocks).matchAll(/"text":"((?:[^"\\]|\\.)*)"/g);
    const { title, text } = describeData(data);
    return [title, text, ...Array.from(found, ([, words]) => words)].join(" ");
  }

  async ofInvoice(reader: Actor, id: string, printed: PrintedInvoice, given?: Language) {
    const { seller } = printed.content;
    const language = given ?? printed.invoice.language;
    const about = await this.entities.get(reader, id);
    const invoice = invoiceContentOf({
      ...printed,
      invoice: { ...printed.invoice, language },
    });
    const record = about && (await this.record(reader, about, seller.country, language));
    return {
      own: sellerOf(seller, language),
      language,
      record: record ? { ...record, invoice } : null,
    };
  }

  async ofProposal(reader: Actor, id: string, printed: PrintedProposal, given?: Language) {
    const language = given ?? printed.language;
    const about = await this.entities.get(reader, id);
    const { seller, brand } = printed;
    const record = about && (await this.record(reader, about, seller.country, language));
    return {
      own: {
        ...sellerOf(seller, language),
        ...(brand && { logo: brand.logoId ?? "", color: brand.color }),
      },
      language,
      record: record
        ? {
            ...record,
            title: printed.proposal.title,
            text: printed.text as Block[],
            proposal: proposalContentOf({ ...printed, language }),
          }
        : null,
    };
  }

  private async record(
    reader: Actor,
    about: Entity,
    from: string,
    language: Language,
  ): Promise<RecordInfo> {
    const { id, data } = about;
    const type = about.type as AssetSubject;
    const values = data as unknown as Record<string, unknown>;
    const read = async <T extends EntityType>(wanted: T, to: unknown) => {
      if (typeof to !== "string") return undefined;
      const found = await this.entities.get(reader, to);
      return found?.type === wanted && !found.deleted ? (found as Entity<T>) : undefined;
    };
    const contact =
      type === "contact" ? (about as Entity<"contact">) : await read("contact", values.contactId);
    const company =
      type === "company"
        ? (about as Entity<"company">)
        : await read("company", values.companyId ?? contact?.data.companyId);
    const party = ({ data }: Entity<"company" | "contact">) => ({
      name: data.name,
      address: linesOf(data.address, data.country, from, language),
      country: data.country,
      vatId: cleanVatId(data.vatId),
      email: data.email,
    });
    const text = async (...parts: ("preparation" | "notes" | "result")[]) =>
      hasBody(type)
        ? ((await this.documents.blocksOf(type, id, parts.length ? parts : undefined)) as Block[])
        : [];
    const isMeeting = type === "meeting";
    const [words, preparation, notes, people, tasks, related] = await Promise.all([
      isMeeting ? text("result") : text(),
      isMeeting ? text("preparation") : [],
      isMeeting ? text("notes") : [],
      this.people(reader, about),
      this.tasks(reader, about),
      this.related(reader, id),
    ]);
    return {
      id,
      type,
      title: titleOfRecord(data),
      fields: Object.fromEntries(
        Object.entries(values).filter(
          ([field]) => !/Id$|^(title|name|statement|issued|payments|position)$/.test(field),
        ),
      ),
      text: words,
      preparation,
      notes,
      url: pageUrl(plural[type], id),
      company: company
        ? { ...party(company), id: company.id, website: company.data.website }
        : null,
      contact: contact ? { ...party(contact), ...personOf(contact) } : null,
      people,
      tasks,
      related,
      invoice: null,
      proposal: null,
    };
  }

  private async people(reader: Actor, { id, type }: Entity): Promise<PersonInfo[]> {
    if (type === "company") {
      const found = (await this.entities.linkedTo(reader, "contact", id)) as Entity<"contact">[];
      return found.map(personOf).sort((a, b) => a.name.localeCompare(b.name));
    }
    if (type !== "meeting" && type !== "opportunity") return [];
    const links = (await this.entities.linkedTo(
      reader,
      type === "meeting" ? "attendee" : "opportunity_contact",
      id,
    )) as Entity<"attendee" | "opportunity_contact">[];
    links.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1));
    const members = await this.actors.list();
    const found = await Promise.all(
      links.map(async ({ data }): Promise<PersonInfo | undefined> => {
        if (data.contactId) {
          const contact = await this.entities.get(reader, data.contactId);
          return contact && personOf(contact as Entity<"contact">);
        }
        const { actorId, name } = data as EntityDataByType["attendee"];
        const known = members.find((member) => member.id === actorId)?.name ?? name;
        return known
          ? { id: actorId ?? "", name: known, role: "", email: "", phone: "" }
          : undefined;
      }),
    );
    return found.filter((person) => person !== undefined);
  }

  private async tasks(reader: Actor, { id }: Entity): Promise<TaskInfo[]> {
    const [direct, sources, members] = await Promise.all([
      this.entities.linkedTo(reader, "task", id) as Promise<Entity<"task">[]>,
      this.entities.linkedTo(reader, "reference", id) as Promise<Entity<"reference">[]>,
      this.actors.list(),
    ]);
    // What came out of a meeting is connected with it, and belongs elsewhere.
    const from = sources
      .filter(({ data }) => data.kind === "source" && data.toId === id)
      .map(({ data }) => data.fromId);
    const others = (await this.entities.severalForAll(from)).filter(
      (each): each is Entity<"task"> => each.type === "task",
    );
    const all = new Map(
      [...direct, ...others]
        .filter((task) => task.data.previousId !== id)
        .map((task) => [task.id, task]),
    );
    return [...all.values()]
      .filter(({ data }) => !data.parentId || data.parentId === id || !all.has(data.parentId))
      .sort(comparePositions)
      .slice(0, MAX_RELATED)
      .map(({ data }) => ({
        title: data.title,
        isDone: data.status === "done",
        status: data.status,
        dueOn: data.dueOn ?? "",
        assignee: members.find((member) => member.id === data.assigneeId)?.name ?? "",
      }));
  }

  private async related(reader: Actor, id: string) {
    const links = (await this.entities.linkedTo(reader, "reference", id)) as Entity<"reference">[];
    const ids = links.map(({ data }) => (data.fromId === id ? data.toId : data.fromId));
    const found = await this.entities.severalForAll([...new Set(ids)].slice(0, MAX_RELATED));
    return found
      .map(({ id, type, data }) => ({ id, type, title: titleOfRecord(data) }))
      .sort((a, b) => a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1));
  }

  /**
   * The pictures that a config, a text or a proposal from before (see `brand`) names. Only what everybody can see: whoever opens the asset may be somebody
   * else than who chose the picture.
   */
  async pictures(config: AssetConfig | null, { own, record }: Context) {
    const { logo } = own as typeof own & { logo?: string };
    const ids = new Set<string>(logo ? [logo] : []);
    const inConfig = (value: Json) => {
      if (typeof value === "string" && UUID.test(value)) ids.add(value);
      else if (value && typeof value === "object") Object.values(value).forEach(inConfig);
    };
    const inText = ({ props, children }: Block) => {
      const id = FILE.exec(String(props.url ?? ""))?.[1];
      if (id) ids.add(id);
      children.forEach(inText);
    };
    if (config) inConfig(config);
    for (const blocks of [record?.text, record?.preparation, record?.notes])
      blocks?.forEach(inText);
    const found = new Map<string, Uint8Array>();
    const files = await this.entities.severalForAll([...ids].slice(0, MAX_PICTURES));
    for (const { id, type, data, content } of files) {
      if (type !== "file" || content?.state === ("missing" satisfies FileContent["state"]))
        continue;
      const { hash, size, mimeType } = data as EntityDataByType["file"];
      if (!mimeType.startsWith("image/") || size > MAX_PICTURE_BYTES) continue;
      try {
        const picture = await this.drawing.picture(hash, () => this.files.contentOf(hash));
        if (picture) found.set(id, picture);
      } catch (error) {
        // Then it says so at the field, like one that is not there.
        if (!(error instanceof RefusedError)) throw error;
      }
    }
    return found;
  }
}

const titleOfRecord = (data: EntityData) =>
  "title" in data
    ? data.title
    : "statement" in data
      ? data.statement
      : "name" in data
        ? (data.name ?? "")
        : "";

const personOf = ({ id, data }: Entity<"contact">): PersonInfo => ({
  id,
  name: data.name,
  role: data.role,
  email: data.email,
  phone: data.phone,
});
