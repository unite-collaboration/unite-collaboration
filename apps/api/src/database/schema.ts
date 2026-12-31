import {
  type AgentProvider,
  type AnyStatus,
  type AssetConfig,
  type AssetSubject,
  type AutomationType,
  assetStatuses,
  automationOccasions,
  categoryColors,
  categoryKinds,
  closedStates,
  companyKinds,
  contactRoles,
  type DesignManifest,
  type EntityData,
  type EntityVersion,
  entityTypes,
  goalStatuses,
  type IssuedInvoice,
  ideaStatuses,
  invoiceKinds,
  invoiceLanguages,
  invoiceStatuses,
  languages,
  MAX_FILE_BYTES,
  MAX_STATUS,
  type Mention,
  meetingStatuses,
  meetingTypes,
  notificationReasons,
  opportunityStages,
  type ProviderKind,
  paymentRhythms,
  projectAreas,
  projectStatuses,
  proposalStatuses,
  referenceKinds,
  SETTINGS_ID,
  type TemplateManifest,
  taskRhythms,
  taskStatuses,
  taxCases,
} from "@unite/contracts";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  foreignKey,
  halfvec,
  index,
  integer,
  json,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Look } from "../assets/look.js";
import type { PrintedProposal } from "../sync/printed-proposal.js";

const moment = (column: string) => timestamp(column, { withTimezone: true });

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

const cascade = { onDelete: "cascade" } as const;
const setNull = { onDelete: "set null" } as const;

export const actorKind = pgEnum("actor_kind", ["human", "agent"]);
export const entityType = pgEnum("entity_type", entityTypes);
export const taskStatus = pgEnum("task_status", taskStatuses);
export const taskRhythm = pgEnum("task_rhythm", taskRhythms);
export const operation = pgEnum("operation", ["create", "update", "delete", "restore"]);

/** A person or an agent. Both write, comment, get assigned and show presence in the same way. */
export const actor = pgTable(
  "actor",
  {
    id: uuid().primaryKey(),
    kind: actorKind().notNull(),
    name: text().notNull(),
    /** Only agents have one, and only if they do not come in through `agent_grant`. People have a `session`. */
    tokenHash: text("token_hash").unique(),
    /** The person an agent works for. */
    ownerId: uuid("owner_id").references((): AnyPgColumn => actor.id),
    disabledAt: moment("disabled_at"),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [
    check("actor_named", sql`btrim(${table.name}) <> ''`),
    check("actor_token", sql`${table.kind} = 'agent' or ${table.tokenHash} is null`),
    check(
      "actor_owned",
      sql`${table.ownerId} is null or (${table.kind} = 'agent' and ${table.ownerId} <> ${table.id})`,
    ),
  ],
);

/** What people look like, small and square. One from their provider, and one they chose, which goes first. */
export const actorPhoto = pgTable(
  "actor_photo",
  {
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    isOwn: boolean("is_own").notNull(),
    image: bytes().notNull(),
    /** Beginning of its SHA-256 hash. */
    version: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.actorId, table.isOwn] })],
);

export const languageName = pgEnum("language", languages);

const EMAIL = "'^[^[:space:]@]+@[^[:space:]@]+$'";

/** The Google account a person signs in with. */
export const account = pgTable(
  "account",
  {
    actorId: uuid("actor_id")
      .primaryKey()
      .references(() => actor.id),
    /** As it was at the provider when they last signed in. */
    email: text().notNull().unique(),
    /**
     * The company the provider said they belong to when they last signed in, empty for none. Null if they have not signed in
     * since unite keeps it: then only signing in again can tell.
     */
    company: text(),
    /** Access was taken away because `MEMBERS` does not name them any more. It comes back as soon as it does. */
    isFormer: boolean("is_former").notNull().default(false),
    emailAlerts: boolean("email_alerts").notNull().default(true),
    /** What emails and push messages are written in. */
    language: languageName().notNull().default("en"),
  },
  (table) => [
    check(
      "account_email",
      sql`${table.email} ~ ${sql.raw(EMAIL)} and ${table.email} = lower(${table.email}) and char_length(${table.email}) <= 254`,
    ),
  ],
);

/**
 * Who somebody is at a provider, one for each. An address can go to somebody else, this never does. Without any, they have not
 * signed in yet: until then, the address decides.
 */
export const identity = pgTable(
  "identity",
  {
    provider: text().$type<ProviderKind>().notNull(),
    subject: text().notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => account.actorId, cascade),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.subject] }),
    unique("identity_once").on(table.actorId, table.provider),
    check("identity_provider", sql`${table.provider} in ('google', 'microsoft', 'oidc')`),
  ],
);

/** One device where a person is signed in. */
export const session = pgTable(
  "session",
  {
    id: uuid().primaryKey(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    tokenHash: text("token_hash").notNull().unique(),
    userAgent: text("user_agent").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    lastUsedAt: moment("last_used_at").notNull().defaultNow(),
    /**
     * Somebody ended it from elsewhere. It is kept, so that the device learns of it and removes its copy
     * of the workspace.
     */
    revokedAt: moment("revoked_at"),
  },
  (table) => [index("session_actor").on(table.actorId)],
);

export const pushKind = pgEnum("push_kind", ["web", "apple"]);

/** Where the device of a session can be reached. Gone as soon as the session is. */
export const pushDevice = pgTable("push_device", {
  id: uuid().primaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .unique()
    .references(() => session.id, cascade),
  kind: pushKind().notNull(),
  /** The address of the browser, or what leads to an app, see `AppleChannel`. */
  address: text().notNull().unique(),
  /** What the message is encrypted with, if the kind needs it. */
  keys: jsonb().$type<{ p256dh: string; auth: string }>(),
});

/** How this server shows push services that it is the same as always. Made once, and never changed. */
export const pushIdentity = pgTable(
  "push_identity",
  { publicKey: text("public_key").notNull(), privateKey: text("private_key").notNull() },
  () => [uniqueIndex("push_identity_single").on(sql`(true)`)],
);

const voiceOwner = () => ({
  actorId: uuid("actor_id").references(() => actor.id),
  contactId: uuid("contact_id").references((): AnyPgColumn => contact.id, cascade),
});

/** How somebody sounded in one meeting, for the apps of everybody. */
export const sharedVoice = pgTable(
  "shared_voice",
  {
    id: uuid().primaryKey(),
    ...voiceOwner(),
    /** Only through `encryption.ts`. */
    print: text().notNull(),
    namedById: uuid("named_by_id")
      .notNull()
      .references(() => actor.id),
    namedAt: moment("named_at").notNull().defaultNow(),
  },
  (table) => [
    check("shared_voice_owner", sql`num_nonnulls(${table.actorId}, ${table.contactId}) = 1`),
    index("shared_voice_contact").on(table.contactId),
  ],
);

/** Who does not want their voice to be recognized. */
export const voiceRefusal = pgTable(
  "voice_refusal",
  {
    id: uuid().primaryKey(),
    actorId: uuid("actor_id")
      .unique()
      .references(() => actor.id),
    contactId: uuid("contact_id")
      .unique()
      .references((): AnyPgColumn => contact.id, cascade),
    enteredById: uuid("entered_by_id")
      .notNull()
      .references(() => actor.id),
    enteredAt: moment("entered_at").notNull().defaultNow(),
  },
  (table) => [
    check("voice_refusal_owner", sql`num_nonnulls(${table.actorId}, ${table.contactId}) = 1`),
  ],
);

/** What every entity has in common. Each type adds its own columns in a table of its own. */
export const entity = pgTable(
  "entity",
  {
    id: uuid().primaryKey(),
    type: entityType().notNull(),
    version: integer().notNull(),
    /** Position in the change feed. Taken from `feed` under the write lock, see SyncService. */
    seq: bigint({ mode: "number" }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => actor.id),
    createdAt: moment("created_at").notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => actor.id),
    updatedAt: moment("updated_at").notNull(),
    deletedAt: moment("deleted_at"),
    /** Went into the trash because this other entity did. See `relations.ts` in the contracts. */
    deletedWith: uuid("deleted_with").references((): AnyPgColumn => entity.id),
    /**
     * Who can see it: everyone if this is null, otherwise those who take part in the conversation with
     * this id, or for a notification the person with this id. Never changes. See `visibility.ts`.
     */
    audience: uuid(),
    /** What it is called where it came from, so that bringing it in again finds it. */
    externalId: text("external_id").unique(),
    sourceUrl: text("source_url"),
    /** Name of the import that brought it here, which can be taken back as a whole. */
    importId: text("import_id"),
  },
  (table) => [
    index("entity_import").on(table.importId).where(sql`${table.importId} is not null`),
    check(
      "entity_private",
      sql`case
        when ${table.type}::text in ('conversation', 'participant', 'message', 'notification', 'view')
          then ${table.audience} is not null
        when ${table.type}::text in ('file', 'comment') then true
        else ${table.audience} is null end`,
    ),
    index("entity_audience").on(table.audience).where(sql`${table.audience} is not null`),
    check("entity_dated", sql`${table.updatedAt} >= ${table.createdAt}`),
    check("entity_versioned", sql`${table.version} > 0`),
    check("entity_not_with_itself", sql`${table.deletedWith} <> ${table.id}`),
    check("entity_trash", sql`${table.deletedWith} is null or ${table.deletedAt} is not null`),
    index("entity_seq").on(table.seq),
    index("entity_deleted").on(table.deletedAt).where(sql`${table.deletedAt} is not null`),
    index("entity_deleted_with").on(table.deletedWith),
  ],
);

/*
 * Limits. The contracts check the same and more, with better messages. This is for everything that does
 * not come through them, so it must never refuse what they allow: see "takes everything" in the tests.
 */
const HASH = "'^[0-9a-f]{64}$'";
const isNamed = (name: string, column: AnyPgColumn) =>
  check(`${name}_named`, sql`btrim(${column}) <> '' and char_length(${column}) <= 500`);
/** The longest each text may be. */
const fits = (name: string, limits: [AnyPgColumn, number][]) =>
  check(
    `${name}_fits`,
    sql.join(
      limits.map(([column, max]) => sql`char_length(${column}) <= ${sql.raw(String(max))}`),
      sql` and `,
    ),
  );
const [SHORT, LONG] = [500, 100_000];
/** Neither infinity nor a year somebody was still typing. */
const areDays = (name: string, columns: AnyPgColumn[]) =>
  check(
    `${name}_days`,
    sql.join(
      columns.map((column) => sql`${column} between '1000-01-01' and '9999-12-31'`),
      sql` and `,
    ),
  );
const isAmount = (name: string, column: AnyPgColumn, min: "0" | "-1e13" = "-1e13") =>
  check(`${name}_amount`, sql`${column} between ${sql.raw(min)} and 1e13`);
const isPlaced = (name: string, column: AnyPgColumn) =>
  check(
    `${name}_placed`,
    sql`${column} ~ '^[A-Za-z][0-9A-Za-z]+$' and char_length(${column}) <= 1000`,
  );
const isList = (name: string, column: AnyPgColumn) =>
  check(`${name}_list`, sql`jsonb_typeof(${column}) = 'array'`);

/** Ids of what is gone for good. That is all that is left, for devices that still have a copy. */
export const erased = pgTable(
  "erased",
  { id: uuid().primaryKey(), seq: bigint({ mode: "number" }).notNull() },
  (table) => [index("erased_seq").on(table.seq)],
);

/**
 * Who left which conversation. For their devices it is as if everything in it had been erased. Goes
 * away when they come back.
 */
export const withdrawn = pgTable(
  "withdrawn",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => entity.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    seq: bigint({ mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.actorId] }),
    index("withdrawn_seq").on(table.seq),
  ],
);

/*
 * Foreign keys follow `relations.ts` in the contracts, so that the database never holds a link into
 * nothing:
 * - What describes an entity goes with it: cascade.
 * - Links and members are emptied: set null.
 * - Parts have no rule. `eraseTree` removes them first, and the database refuses if it misses one.
 *
 * Triggers, which Drizzle does not know, make sure that every row and every link is of the right type:
 * see `check_types` in the migrations. A new type, or a link to several types, needs one as well.
 */

const entityId = () =>
  uuid()
    .primaryKey()
    .references(() => entity.id, cascade);
const cents = (column: string) => bigint(column, { mode: "number" });
const day = (column: string) => date(column, { mode: "string" });
/** A moment that reads the same way it was written: as an ISO string in UTC. */
const isoMoment = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});
const closedAt = () => isoMoment("closed_at");
/** Letters in the order of their codes, as in `order.ts` in the contracts, whatever the language. */
const position = customType<{ data: string }>({ dataType: () => 'text COLLATE "C"' });
const mentions = () => jsonb().$type<Mention[]>().notNull().default([]);
/** The same rule as in `closing.ts` in the contracts. */
const closes = (name: string, state: AnyPgColumn, at: AnyPgColumn, closed: readonly string[]) =>
  check(
    `${name}_closed`,
    sql`(${state} in (${sql.raw(closed.map((each) => `'${each}'`).join(", "))})) = (${at} is not null)`,
  );
const isPercent = (name: string, column: AnyPgColumn) =>
  check(`${name}_percent`, sql`${column} between 0 and 100`);

const country = () => text().notNull().default("AT");
const isCountry = (name: string, column: AnyPgColumn) =>
  check(`${name}_country`, sql`${column} ~ '^[A-Z]{2}$'`);

export const companyKind = pgEnum("company_kind", companyKinds);
export const company = pgTable(
  "company",
  {
    id: entityId(),
    name: text().notNull(),
    kind: companyKind().notNull(),
    website: text().notNull(),
    email: text().notNull(),
    phone: text().notNull(),
    address: text().notNull(),
    country: country(),
    vatId: text("vat_id").notNull(),
    industry: text().notNull().default(""),
    region: text().notNull().default(""),
  },
  (table) => [
    isNamed("company", table.name),
    isCountry("company", table.country),
    fits("company", [
      [table.website, SHORT],
      [table.email, SHORT],
      [table.phone, SHORT],
      [table.address, SHORT],
      [table.vatId, SHORT],
      [table.industry, SHORT],
      [table.region, SHORT],
    ]),
  ],
);
const companyId = () => uuid("company_id").references(() => company.id, setNull);

export const contact = pgTable(
  "contact",
  {
    id: entityId(),
    name: text().notNull(),
    companyId: companyId(),
    role: text().notNull(),
    email: text().notNull(),
    phone: text().notNull(),
    address: text().notNull().default(""),
    country: country(),
    vatId: text("vat_id").notNull().default(""),
  },
  (table) => [
    isNamed("contact", table.name),
    isCountry("contact", table.country),
    fits("contact", [
      [table.role, SHORT],
      [table.email, SHORT],
      [table.phone, SHORT],
      [table.address, SHORT],
      [table.vatId, SHORT],
    ]),
    index("contact_company").on(table.companyId),
  ],
);

const contactId = () => uuid("contact_id").references(() => contact.id, setNull);

export const opportunityStage = pgEnum("opportunity_stage", opportunityStages);
const categoryId = () => uuid("category_id").references((): AnyPgColumn => category.id, setNull);
export const opportunity = pgTable(
  "opportunity",
  {
    id: entityId(),
    name: text().notNull(),
    stage: opportunityStage().notNull(),
    companyId: companyId(),
    contactId: contactId(),
    ownerId: uuid("owner_id").references(() => actor.id),
    amount: cents("amount"),
    probability: integer(),
    closesOn: day("closes_on"),
    categoryId: categoryId(),
    summary: text().notNull().default(""),
    trigger: text().notNull().default(""),
    lostReason: text("lost_reason").notNull().default(""),
    closedAt: closedAt(),
  },
  (table) => [
    isNamed("opportunity", table.name),
    fits("opportunity", [
      [table.summary, 5_000],
      [table.trigger, SHORT],
      [table.lostReason, SHORT],
    ]),
    areDays("opportunity", [table.closesOn]),
    isAmount("opportunity", table.amount),
    closes("opportunity", table.stage, table.closedAt, closedStates.opportunity),
    isPercent("opportunity", table.probability),
    index("opportunity_company").on(table.companyId),
    index("opportunity_by_contact").on(table.contactId),
    index("opportunity_category").on(table.categoryId),
  ],
);

export const contactRole = pgEnum("contact_role", contactRoles);
export const opportunityContact = pgTable(
  "opportunity_contact",
  {
    id: entityId(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunity.id),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contact.id),
    roles: contactRole().array().notNull().default([]),
    note: text().notNull(),
  },
  (table) => [
    fits("opportunity_contact", [[table.note, SHORT]]),
    index("opportunity_contact_opportunity").on(table.opportunityId),
    index("opportunity_contact_contact").on(table.contactId),
  ],
);

export const goalStatus = pgEnum("goal_status", goalStatuses);
export const goal = pgTable(
  "goal",
  {
    id: entityId(),
    title: text().notNull(),
    status: goalStatus().notNull(),
    measuredBy: text("measured_by").notNull(),
    summary: text().notNull().default(""),
    targetOn: day("target_on"),
    reviewOn: day("review_on"),
    ownerId: uuid("owner_id").references(() => actor.id),
  },
  (table) => [
    isNamed("goal", table.title),
    fits("goal", [
      [table.measuredBy, SHORT],
      [table.summary, 5_000],
    ]),
    areDays("goal", [table.targetOn, table.reviewOn]),
  ],
);
const goalId = () => uuid("goal_id").references(() => goal.id, setNull);

export const projectArea = pgEnum("project_area", projectAreas);
export const projectStatus = pgEnum("project_status", projectStatuses);
export const project = pgTable(
  "project",
  {
    id: entityId(),
    name: text().notNull(),
    status: projectStatus().notNull().default("active"),
    companyId: companyId(),
    contactId: contactId(),
    ownerId: uuid("owner_id").references(() => actor.id),
    area: projectArea(),
    goalId: goalId(),
    opportunityId: uuid("opportunity_id").references(() => opportunity.id, setNull),
    icon: text().notNull().default(""),
    startsOn: day("starts_on"),
    dueOn: day("due_on"),
    closedAt: closedAt(),
  },
  (table) => [
    isNamed("project", table.name),
    fits("project", [[table.icon, 32]]),
    areDays("project", [table.startsOn, table.dueOn]),
    closes("project", table.status, table.closedAt, closedStates.project),
    index("project_company").on(table.companyId),
    index("project_contact").on(table.contactId),
    index("project_goal").on(table.goalId),
    index("project_opportunity").on(table.opportunityId),
  ],
);
const projectId = () => uuid("project_id").references(() => project.id, setNull);

export const task = pgTable(
  "task",
  {
    id: entityId(),
    title: text().notNull(),
    status: taskStatus().notNull(),
    /** Main task of a subtask. That there is only one level is decided in `completion.ts`. */
    parentId: uuid("parent_id").references((): AnyPgColumn => task.id, setNull),
    projectId: projectId(),
    aboutId: uuid("about_id").references(() => entity.id, setNull),
    assigneeId: uuid("assignee_id").references(() => actor.id),
    dueOn: day("due_on"),
    waitingFor: text("waiting_for").notNull().default(""),
    /** Makes the next one when it is done, see `recurring.ts`. */
    rhythm: taskRhythm(),
    /** The one before it, if it comes again. */
    previousId: uuid("previous_id").references((): AnyPgColumn => task.id, setNull),
    closedAt: closedAt(),
    position: position().notNull(),
  },
  (table) => [
    isNamed("task", table.title),
    fits("task", [[table.waitingFor, SHORT]]),
    areDays("task", [table.dueOn]),
    isPlaced("task", table.position),
    index("task_position").on(table.position),
    closes("task", table.status, table.closedAt, closedStates.task),
    check(
      "task_inside",
      sql`${table.parentId} is null or (${table.projectId} is null and ${table.rhythm} is null and ${table.parentId} <> ${table.id})`,
    ),
    index("task_parent").on(table.parentId),
    index("task_previous").on(table.previousId),
    index("task_project").on(table.projectId),
    index("task_about").on(table.aboutId),
  ],
);

/** The title. The text itself is in `bodyUpdate`, like that of meetings and proposals. */
export const document = pgTable(
  "document",
  {
    id: entityId(),
    title: text().notNull(),
    /** The trigger `document_tree` makes sure that nothing is inside itself. */
    parentId: uuid("parent_id").references((): AnyPgColumn => document.id, setNull),
    position: position().notNull(),
    icon: text().notNull().default(""),
    companyId: companyId(),
    contactId: contactId(),
    projectId: projectId(),
    aboutId: uuid("about_id").references(() => entity.id, setNull),
  },
  (table) => [
    isNamed("document", table.title),
    fits("document", [[table.icon, 32]]),
    index("document_about").on(table.aboutId),
    isPlaced("document", table.position),
    index("document_parent").on(table.parentId, table.position),
    index("document_company").on(table.companyId),
    index("document_contact").on(table.contactId),
    index("document_project").on(table.projectId),
  ],
);

export const meetingType = pgEnum("meeting_type", meetingTypes);
export const meetingStatus = pgEnum("meeting_status", meetingStatuses);
export const meeting = pgTable(
  "meeting",
  {
    id: entityId(),
    title: text().notNull(),
    status: meetingStatus().notNull().default("created"),
    type: meetingType(),
    /** Only if the time is not known. */
    on: day("on"),
    startsAt: isoMoment("starts_at"),
    location: text().notNull(),
    companyId: companyId(),
    opportunityId: uuid("opportunity_id").references(() => opportunity.id, setNull),
    projectId: projectId(),
  },
  (table) => [
    isNamed("meeting", table.title),
    areDays("meeting", [table.on]),
    check("meeting_when", sql`${table.on} is null or ${table.startsAt} is null`),
    fits("meeting", [[table.location, SHORT]]),
    index("meeting_opportunity").on(table.opportunityId),
    index("meeting_company").on(table.companyId),
    index("meeting_project").on(table.projectId),
  ],
);

export const attendee = pgTable(
  "attendee",
  {
    id: entityId(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meeting.id),
    actorId: uuid("actor_id").references(() => actor.id),
    contactId: uuid("contact_id").references(() => contact.id),
    name: text(),
  },
  (table) => [
    isNamed("attendee", table.name),
    index("attendee_meeting").on(table.meetingId),
    index("attendee_contact").on(table.contactId),
    check(
      "attendee_is_somebody",
      sql`num_nonnulls(${table.actorId}, ${table.contactId}, ${table.name}) = 1`,
    ),
  ],
);

/** The recording itself is a list in a Yjs document, see `documents/transcript.ts`. */
export const transcript = pgTable(
  "transcript",
  {
    id: entityId(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meeting.id),
  },
  (table) => [index("transcript_meeting").on(table.meetingId)],
);

const STATEMENT = 1_000;
const isStated = (name: string, column: AnyPgColumn) =>
  check(
    `${name}_stated`,
    sql`btrim(${column}) <> '' and char_length(${column}) <= ${sql.raw(String(STATEMENT))}`,
  );
const meetingId = () => uuid("meeting_id").references(() => meeting.id, setNull);

export const ideaStatus = pgEnum("idea_status", ideaStatuses);
export const idea = pgTable(
  "idea",
  {
    id: entityId(),
    title: text().notNull(),
    status: ideaStatus().notNull(),
    need: text().notNull(),
    product: text().notNull(),
    goalId: goalId(),
  },
  (table) => [
    isNamed("idea", table.title),
    fits("idea", [
      [table.need, 2_000],
      [table.product, SHORT],
    ]),
    index("idea_goal").on(table.goalId),
  ],
);

export const feedback = pgTable(
  "feedback",
  {
    id: entityId(),
    statement: text().notNull(),
    companyId: companyId(),
    contactId: contactId(),
    meetingId: meetingId(),
    at: integer(),
    alsoAt: integer("also_at").array().notNull().default([]),
    source: text().notNull(),
    saidOn: day("said_on"),
    important: boolean().notNull(),
  },
  (table) => [
    isStated("feedback", table.statement),
    fits("feedback", [[table.source, SHORT]]),
    areDays("feedback", [table.saidOn]),
    check("feedback_at", sql`${table.at} between 0 and 1000000`),
    check(
      "feedback_also_at",
      sql`0 <= all (${table.alsoAt}) and 1000000 >= all (${table.alsoAt}) and cardinality(${table.alsoAt}) <= 100`,
    ),
    index("feedback_company").on(table.companyId),
    index("feedback_contact").on(table.contactId),
    index("feedback_meeting").on(table.meetingId),
  ],
);

export const automationOccasion = pgEnum("automation_occasion", automationOccasions);
/** What Claude does again and again. The instructions are in `bodyUpdate`. */
export const automation = pgTable(
  "automation",
  {
    id: entityId(),
    title: text().notNull(),
    occasion: automationOccasion().notNull(),
    recordType: entityType("record_type").$type<AutomationType>(),
    reaches: text().$type<AnyStatus>(),
    startsItself: boolean("starts_itself").notNull(),
    weekdays: integer().array().notNull(),
    monthDay: integer("month_day"),
    time: text().notNull(),
    meetingType: meetingType("meeting_type"),
  },
  (table) => [
    isNamed("automation", table.title),
    check(
      "automation_weekdays",
      sql`1 <= all (${table.weekdays}) and 7 >= all (${table.weekdays}) and cardinality(${table.weekdays}) <= 7`,
    ),
    fits("automation", [[table.reaches, MAX_STATUS]]),
    check("automation_month_day", sql`${table.monthDay} between 1 and 31`),
    check("automation_time", sql`${table.time} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);

/** One time an automation was started. How far Claude is with it, and what it answered, is in `agentRequest`. */
export const run = pgTable(
  "run",
  {
    id: entityId(),
    automationId: uuid("automation_id")
      .notNull()
      .references(() => automation.id, cascade),
    aboutId: uuid("about_id").references(() => entity.id, setNull),
    byItself: boolean("by_itself").notNull(),
  },
  (table) => [index("run_automation").on(table.automationId), index("run_about").on(table.aboutId)],
);

/** Since when an automation starts by itself, so that switching it on does not catch up on what was before. */
export const automationState = pgTable("automation_state", {
  automationId: uuid("automation_id")
    .primaryKey()
    .references(() => entity.id, cascade),
  activeSince: moment("active_since").notNull(),
});

/** The automations in which Claude did what set this one off, so that no chain of them goes round in circles. */
const causes = () => uuid().array().notNull().default(sql`'{}'::uuid[]`);

/**
 * Somebody has made or moved a record that sets off an automation of theirs. Written together with that change, so that it
 * is never lost, and gone as soon as it has started.
 */
export const automationCue = pgTable(
  "automation_cue",
  {
    /** Becomes the id of the run. */
    id: uuid().primaryKey().defaultRandom(),
    automationId: uuid("automation_id")
      .notNull()
      .references(() => automation.id, cascade),
    aboutId: uuid("about_id")
      .notNull()
      .references(() => entity.id, cascade),
    at: moment("at").notNull().defaultNow(),
    causes: causes(),
  },
  (table) => [
    unique("automation_cue_once").on(table.automationId, table.aboutId),
    index("automation_cue_about").on(table.aboutId),
  ],
);

/**
 * Every time something was due to start by itself, whether it could or not. It stays when the run is deleted, so that
 * nothing ever starts twice for the same reason.
 */
export const automationStart = pgTable(
  "automation_start",
  {
    /** Follows from what it was for, and is the id of the run. */
    id: uuid().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => actor.id),
    at: moment("at").notNull().defaultNow(),
    causes: causes(),
  },
  (table) => [index("automation_start_owner").on(table.ownerId, table.at)],
);

export const referenceKind = pgEnum("reference_kind", referenceKinds);
export const reference = pgTable(
  "reference",
  {
    id: entityId(),
    fromId: uuid("from_id")
      .notNull()
      .references(() => entity.id),
    toId: uuid("to_id")
      .notNull()
      .references(() => entity.id),
    kind: referenceKind().notNull().default("related"),
    at: integer(),
  },
  (table) => [
    check("reference_at", sql`${table.at} between 0 and 1000000`),
    check("reference_to_another", sql`${table.fromId} <> ${table.toId}`),
    index("reference_from").on(table.fromId),
    index("reference_to").on(table.toId),
  ],
);

export const proposalStatus = pgEnum("proposal_status", proposalStatuses);
/** The asset that is the PDF of it. */
const layoutId = () => uuid("layout_id").references((): AnyPgColumn => asset.id, setNull);

export const proposal = pgTable(
  "proposal",
  {
    id: entityId(),
    title: text().notNull(),
    number: integer().unique(),
    version: text().notNull().default("1.0"),
    status: proposalStatus().notNull(),
    opportunityId: uuid("opportunity_id").references(() => opportunity.id, setNull),
    companyId: companyId(),
    contactId: contactId(),
    projectId: projectId(),
    sentOn: day("sent_on"),
    validUntil: day("valid_until"),
    discount: doublePrecision().notNull().default(0),
    categoryId: categoryId(),
    layoutId: layoutId(),
    closedAt: closedAt(),
  },
  (table) => [
    isNamed("proposal", table.title),
    areDays("proposal", [table.sentOn, table.validUntil]),
    check("proposal_number_positive", sql`${table.number} > 0`),
    fits("proposal", [[table.version, 20]]),
    isPercent("proposal", table.discount),
    closes("proposal", table.status, table.closedAt, closedStates.proposal),
    index("proposal_opportunity").on(table.opportunityId),
    index("proposal_company").on(table.companyId),
    index("proposal_contact").on(table.contactId),
    index("proposal_project").on(table.projectId),
    index("proposal_layout").on(table.layoutId),
    index("proposal_category").on(table.categoryId),
  ],
);

/** What the customer has got, exactly as it was. Goes with the proposal when it is erased. */
export const proposalVersion = pgTable(
  "proposal_version",
  {
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposal.id, { onDelete: "cascade" }),
    /** The order in which they were sent. What people call it is in the content. */
    sequence: integer().notNull(),
    content: jsonb().$type<PrintedProposal>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.proposalId, table.sequence] })],
);

export const categoryKind = pgEnum("category_kind", categoryKinds);
export const categoryColor = pgEnum("category_color", categoryColors);
export const category = pgTable(
  "category",
  {
    id: entityId(),
    title: text().notNull(),
    kind: categoryKind().notNull(),
    color: categoryColor().notNull(),
    isPassedOn: boolean("is_passed_on").notNull(),
    position: position().notNull(),
  },
  (table) => [isNamed("category", table.title), isPlaced("category", table.position)],
);

export const paymentRhythm = pgEnum("payment_rhythm", paymentRhythms);
const proposalId = () => uuid("proposal_id").references(() => proposal.id, setNull);

/** What money that comes in and money that goes out have in common, see `movement` in the contracts. */
const movement = () => ({
  id: entityId(),
  title: text().notNull(),
  amount: cents("amount").notNull(),
  tax: cents("tax").notNull(),
  dueOn: day("due_on").notNull(),
  paidOn: day("paid_on"),
  rhythm: paymentRhythm(),
  endsOn: day("ends_on"),
  settledUntil: day("settled_until"),
  recurringOn: day("recurring_on"),
  probability: integer().notNull(),
  companyId: companyId(),
  contactId: contactId(),
  projectId: projectId(),
  categoryId: categoryId(),
});
type Movement = Record<
  Exclude<keyof ReturnType<typeof movement>, "id"> | "recurringId",
  AnyPgColumn
>;
const isMovement = (name: string, table: Movement) => [
  isNamed(name, table.title),
  areDays(name, [table.dueOn, table.paidOn, table.endsOn, table.settledUntil, table.recurringOn]),
  isAmount(name, table.amount, "0"),
  check(`${name}_tax`, sql`${table.tax} between 0 and 1e13`),
  isPercent(name, table.probability),
  check(`${name}_date`, sql`${table.recurringId} is null or ${table.recurringOn} is not null`),
  check(
    `${name}_rhythm`,
    sql`case when ${table.rhythm} is null then ${table.endsOn} is null and ${table.settledUntil} is null
      else ${table.paidOn} is null end`,
  ),
  index(`${name}_recurring`).on(table.recurringId, table.recurringOn),
  index(`${name}_company`).on(table.companyId),
  index(`${name}_contact`).on(table.contactId),
  index(`${name}_project`).on(table.projectId),
  index(`${name}_category`).on(table.categoryId),
];

export const income = pgTable(
  "income",
  {
    ...movement(),
    recurringId: uuid("recurring_id").references((): AnyPgColumn => income.id, setNull),
    proposalId: proposalId(),
  },
  (table) => [...isMovement("income", table), index("income_proposal").on(table.proposalId)],
);

export const expense = pgTable(
  "expense",
  {
    ...movement(),
    recurringId: uuid("recurring_id").references((): AnyPgColumn => expense.id, setNull),
    isForecast: boolean("is_forecast").notNull().default(false),
    billedOn: day("billed_on"),
    reference: text().notNull(),
  },
  (table) => [
    ...isMovement("expense", table),
    fits("expense", [[table.reference, SHORT]]),
    check("expense_billed", sql`${table.billedOn} between '1000-01-01' and '9999-12-31'`),
  ],
);

export const invoiceStatus = pgEnum("invoice_status", invoiceStatuses);
export const invoiceKind = pgEnum("invoice_kind", invoiceKinds);
export const taxCase = pgEnum("tax_case", taxCases);
export const invoiceLanguage = pgEnum("invoice_language", invoiceLanguages);
export const invoice = pgTable(
  "invoice",
  {
    id: entityId(),
    title: text().notNull(),
    number: text().unique(),
    status: invoiceStatus().notNull(),
    kind: invoiceKind().notNull(),
    companyId: companyId(),
    contactId: contactId(),
    projectId: projectId(),
    proposalId: proposalId(),
    incomeId: uuid("income_id").references(() => income.id, setNull),
    incomeOn: day("income_on"),
    categoryId: categoryId(),
    finalId: uuid("final_id").references((): AnyPgColumn => invoice.id, setNull),
    cancelsId: uuid("cancels_id").references((): AnyPgColumn => invoice.id, setNull),
    servedFrom: day("served_from"),
    servedUntil: day("served_until"),
    taxCase: taxCase("tax_case").notNull(),
    discount: doublePrecision().notNull(),
    paymentDays: integer("payment_days").notNull(),
    reference: text().notNull(),
    language: invoiceLanguage().notNull(),
    text: text().notNull(),
    layoutId: layoutId(),
    issuedOn: day("issued_on"),
    dueOn: day("due_on"),
    sentOn: day("sent_on"),
    payments: jsonb().$type<{ on: string; amount: number }[]>().notNull(),
    issued: jsonb().$type<IssuedInvoice>(),
  },
  (table) => [
    isNamed("invoice", table.title),
    fits("invoice", [
      [table.number, SHORT],
      [table.reference, SHORT],
      [table.text, 5_000],
    ]),
    areDays("invoice", [
      table.incomeOn,
      table.servedFrom,
      table.servedUntil,
      table.issuedOn,
      table.dueOn,
      table.sentOn,
    ]),
    isPercent("invoice", table.discount),
    check("invoice_payment_days", sql`${table.paymentDays} between 0 and 365`),
    // Whatever has a number says all that was printed, and nothing else has one.
    check(
      "invoice_issued",
      sql`(${table.status} <> 'draft') = (num_nonnulls(${table.number}, ${table.issuedOn}, ${table.dueOn}, ${table.issued}) = 4)
        and (${table.status} <> 'draft' or num_nonnulls(${table.number}, ${table.issuedOn}, ${table.dueOn}, ${table.issued}) = 0)`,
    ),
    index("invoice_company").on(table.companyId),
    index("invoice_contact").on(table.contactId),
    index("invoice_project").on(table.projectId),
    index("invoice_proposal").on(table.proposalId),
    index("invoice_income").on(table.incomeId),
    index("invoice_final").on(table.finalId),
    index("invoice_cancels").on(table.cancelsId),
    index("invoice_layout").on(table.layoutId),
    index("invoice_category").on(table.categoryId),
  ],
);

/**
 * An issued invoice as it went to the customer. It is made once and then kept, since a newer version of unite could make
 * it look different.
 */
export const invoicePdf = pgTable("invoice_pdf", {
  invoiceId: uuid("invoice_id")
    .primaryKey()
    .references(() => invoice.id, cascade),
  /** What it is drawn with, noted when it is issued. Null for the template that unite comes with. */
  look: jsonb().$type<Look>(),
  /** Empty until somebody wants to see it for the first time. */
  content: bytes(),
  createdAt: moment("created_at").notNull().defaultNow(),
});

export const lineItem = pgTable(
  "line_item",
  {
    id: entityId(),
    proposalId: uuid("proposal_id").references(() => proposal.id),
    invoiceId: uuid("invoice_id").references(() => invoice.id),
    title: text().notNull(),
    description: text().notNull(),
    position: position().notNull(),
    quantity: doublePrecision().notNull(),
    maxQuantity: doublePrecision("max_quantity"),
    rhythm: paymentRhythm(),
    unit: text().notNull(),
    unitPrice: cents("unit_price").notNull(),
    taxRate: doublePrecision("tax_rate").notNull(),
  },
  (table) => [
    isNamed("line_item", table.title),
    fits("line_item", [
      [table.description, LONG],
      [table.unit, SHORT],
    ]),
    isPlaced("line_item", table.position),
    isAmount("line_item", table.unitPrice),
    check("line_item_quantity", sql`${table.quantity} between -1e9 and 1e9`),
    check("line_item_max_quantity", sql`${table.maxQuantity} between 0 and 1e9`),
    isPercent("line_item", table.taxRate),
    check("line_item_of_one", sql`num_nonnulls(${table.proposalId}, ${table.invoiceId}) = 1`),
    index("line_item_proposal").on(table.proposalId),
    index("line_item_invoice").on(table.invoiceId),
  ],
);

export const releaseKind = pgEnum("release_kind", ["design_system", "template"]);
/**
 * One upload of a design system or a template, named by the SHA-256 hash of its files. It never changes and never goes:
 * whatever was made with it can be drawn again, and an older version of a template can be restored.
 */
export const release = pgTable(
  "release",
  {
    hash: text().primaryKey(),
    kind: releaseKind().notNull(),
    /** For a template: the release of the design system it was checked with. */
    designHash: text("design_hash").references((): AnyPgColumn => release.hash),
    /** The files as they were uploaded. */
    source: bytes().notNull(),
    /** What `compile` in the kit made of them. */
    compiled: bytes().notNull(),
    /** Not as `jsonb`, which forgets the order of the fields. */
    manifest: json().$type<TemplateManifest | DesignManifest>().notNull(),
    /** Its first page with its example, as WebP. */
    preview: bytes().notNull(),
    createdBy: uuid("created_by").references(() => actor.id),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [
    check("release_hash", sql`${table.hash} ~ ${sql.raw(HASH)}`),
    check("release_design", sql`(${table.kind} = 'template') = (${table.designHash} is not null)`),
  ],
);
const releaseOf = (column: string) =>
  text(column)
    .notNull()
    .references(() => release.hash);

export const designSystem = pgTable(
  "design_system",
  {
    id: entityId(),
    title: text().notNull(),
    description: text().notNull(),
    release: releaseOf("release"),
  },
  (table) => [
    isNamed("design_system", table.title),
    fits("design_system", [[table.description, 2_000]]),
  ],
);

export const template = pgTable(
  "template",
  {
    id: entityId(),
    title: text().notNull(),
    description: text().notNull(),
    designSystemId: uuid("design_system_id").references(() => designSystem.id, setNull),
    release: releaseOf("release"),
    recordTypes: entityType("record_types").array().$type<AssetSubject[]>().notNull(),
    prints: text().$type<"invoice" | "proposal">(),
  },
  (table) => [
    isNamed("template", table.title),
    fits("template", [[table.description, 2_000]]),
    check("template_prints", sql`${table.prints} in ('invoice', 'proposal')`),
    index("template_design").on(table.designSystemId),
  ],
);

export const assetStatus = pgEnum("asset_status", assetStatuses);
export const asset = pgTable(
  "asset",
  {
    id: entityId(),
    title: text().notNull(),
    status: assetStatus().notNull(),
    finalOn: day("final_on"),
    templateId: uuid("template_id").references(() => template.id, setNull),
    aboutId: uuid("about_id").references(() => entity.id, setNull),
    config: jsonb().$type<AssetConfig>().notNull(),
    templateRelease: releaseOf("template_release"),
    designRelease: releaseOf("design_release"),
  },
  (table) => [
    isNamed("asset", table.title),
    areDays("asset", [table.finalOn]),
    check("asset_final", sql`(${table.status} = 'final') = (${table.finalOn} is not null)`),
    check("asset_config", sql`jsonb_typeof(${table.config}) = 'object'`),
    index("asset_template").on(table.templateId),
    index("asset_about").on(table.aboutId),
  ],
);

/** The PDF of a `final` asset. It is drawn before the status changes, and `fingerprint` says of what. */
export const assetPdf = pgTable("asset_pdf", {
  assetId: uuid("asset_id")
    .primaryKey()
    .references(() => asset.id, cascade),
  fingerprint: text().notNull(),
  content: bytes().notNull(),
  createdAt: moment("created_at").notNull().defaultNow(),
});

/** Applies everywhere. One row, see `SETTINGS_ID` in the contracts. */
export const settings = pgTable(
  "settings",
  {
    id: entityId(),
    currency: text().notNull(),
    taxRate: doublePrecision("tax_rate").notNull(),
    nextProposalNumber: integer("next_proposal_number").notNull(),
    companyName: text("company_name").notNull().default(""),
    companyAddress: text("company_address").notNull().default(""),
    companyCountry: text("company_country").notNull().default("AT"),
    vatId: text("vat_id").notNull().default(""),
    taxNumber: text("tax_number").notNull().default(""),
    registerNumber: text("register_number").notNull().default(""),
    registerCourt: text("register_court").notNull().default(""),
    iban: text().notNull().default(""),
    bic: text().notNull().default(""),
    invoiceEmail: text("invoice_email").notNull().default(""),
    phone: text().notNull().default(""),
    website: text().notNull().default(""),
    smallBusiness: boolean("small_business").notNull().default(false),
    paymentDays: integer("payment_days").notNull().default(14),
    invoicePrefix: text("invoice_prefix").notNull().default("{year}-"),
    nextInvoiceNumber: integer("next_invoice_number").notNull().default(1),
    invoiceFooter: text("invoice_footer").notNull().default(""),
    logoId: uuid("logo_id").references((): AnyPgColumn => file.id, setNull),
    color: text().notNull().default(""),
    invoiceTemplateId: uuid("invoice_template_id").references(
      (): AnyPgColumn => template.id,
      setNull,
    ),
    proposalTemplateId: uuid("proposal_template_id").references(
      (): AnyPgColumn => template.id,
      setNull,
    ),
  },
  (table) => [
    check("settings_currency", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check(
      "settings_number",
      sql`${table.nextProposalNumber} > 0 and ${table.nextInvoiceNumber} > 0`,
    ),
    isCountry("settings", table.companyCountry),
    check("settings_payment_days", sql`${table.paymentDays} between 0 and 365`),
    fits("settings", [
      [table.companyName, SHORT],
      [table.companyAddress, SHORT],
      [table.vatId, SHORT],
      [table.taxNumber, SHORT],
      [table.registerNumber, SHORT],
      [table.registerCourt, SHORT],
      [table.iban, SHORT],
      [table.bic, SHORT],
      [table.invoiceEmail, SHORT],
      [table.phone, SHORT],
      [table.website, SHORT],
      [table.invoicePrefix, 50],
      [table.invoiceFooter, 1_000],
    ]),
    check("settings_color", sql`${table.color} ~ '^(#[0-9a-f]{6})?$'`),
    check("settings_single", sql`${table.id} = '${sql.raw(SETTINGS_ID)}'`),
    isPercent("settings", table.taxRate),
  ],
);

export const conversation = pgTable(
  "conversation",
  { id: entityId(), name: text().notNull() },
  (table) => [fits("conversation", [[table.name, SHORT]])],
);

export const participant = pgTable(
  "participant",
  {
    id: entityId(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    readAt: isoMoment("read_at"),
  },
  (table) => [
    index("participant_conversation").on(table.conversationId),
    index("participant_actor").on(table.actorId),
  ],
);

export const message = pgTable(
  "message",
  {
    id: entityId(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id),
    body: text().notNull(),
    mentions: mentions(),
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => message.id, setNull),
  },
  (table) => [
    /** For the key `message_thread` in the migration: an answer stays in the same conversation. */
    unique("message_place").on(table.id, table.conversationId),
    fits("message", [[table.body, LONG]]),
    isList("message", table.mentions),
    index("message_conversation").on(table.conversationId),
    index("message_reply_to").on(table.replyToId),
  ],
);

/** What people say about a file. The file itself is in S3, and what is known about it in `blob`. */
export const file = pgTable(
  "file",
  {
    id: entityId(),
    name: text().notNull(),
    description: text().notNull(),
    targetId: uuid("target_id").references(() => entity.id, setNull),
    /** Not a foreign key: the entry may arrive before the upload is finished. */
    hash: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    mimeType: text("mime_type").notNull(),
  },
  (table) => [
    isNamed("file", table.name),
    fits("file", [
      [table.description, LONG],
      [table.mimeType, 200],
    ]),
    check(
      "file_content",
      sql`${table.hash} ~ ${sql.raw(HASH)} and ${table.size} between 0 and ${sql.raw(String(MAX_FILE_BYTES))}`,
    ),
    index("file_hash").on(table.hash),
    index("file_target").on(table.targetId),
  ],
);

export const readingState = pgEnum("reading_state", ["waiting", "done", "failed", "deleting"]);

/** An uploaded file, by its SHA-256 hash. Also the list of files that still have to be read. */
export const blob = pgTable(
  "blob",
  {
    hash: text().primaryKey(),
    size: bigint({ mode: "number" }).notNull(),
    state: readingState().notNull().default("waiting"),
    attempts: integer().notNull().default(0),
    text: text().notNull().default(""),
    preview: boolean().notNull().default(false),
    uploadedAt: moment("uploaded_at").notNull().defaultNow(),
  },
  (table) => [
    check("blob_content", sql`${table.hash} ~ ${sql.raw(HASH)} and ${table.size} >= 0`),
    check("blob_attempts", sql`${table.attempts} >= 0`),
  ],
);

export const comment = pgTable(
  "comment",
  {
    id: entityId(),
    targetId: uuid("target_id")
      .notNull()
      .references(() => entity.id),
    /** First comment of the thread. Always about the same as that one. */
    parentId: uuid("parent_id"),
    body: text().notNull(),
    mentions: mentions(),
    resolvedAt: isoMoment("resolved_at"),
    blockId: text("block_id"),
    quote: text().notNull().default(""),
  },
  (table) => [
    check("comment_said", sql`btrim(${table.body}) <> ''`),
    fits("comment", [
      [table.body, LONG],
      [table.blockId, 100],
      [table.quote, 500],
    ]),
    isList("comment", table.mentions),
    unique("comment_place").on(table.id, table.targetId),
    foreignKey({
      name: "comment_thread",
      columns: [table.parentId, table.targetId],
      foreignColumns: [table.id, table.targetId],
    }),
    check("comment_resolved", sql`${table.parentId} is null or ${table.resolvedAt} is null`),
    index("comment_target").on(table.targetId),
    index("comment_parent").on(table.parentId),
  ],
);

/** A list with its filters, under a name, or a record with a star. For one person: that is its audience. */
export const view = pgTable(
  "view",
  { id: entityId(), title: text().notNull(), link: text().notNull() },
  (table) => [
    isNamed("view", table.title),
    check(
      "view_is_page",
      sql`${table.link} ~ '^/[a-z]+(/[0-9a-f-]{36})?(\\?[A-Za-z0-9_%&=.~*+-]*)?$' and char_length(${table.link}) <= ${sql.raw(String(SHORT))}`,
    ),
  ],
);

export const notificationReason = pgEnum("notification_reason", notificationReasons);
export const notification = pgTable(
  "notification",
  {
    id: entityId(),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => actor.id),
    reason: notificationReason().notNull(),
    aboutId: uuid("about_id")
      .notNull()
      .references(() => entity.id),
    commentId: uuid("comment_id").references(() => entity.id),
    byId: uuid("by_id")
      .notNull()
      .references(() => actor.id),
    readAt: isoMoment("read_at"),
    done: boolean().notNull(),
  },
  (table) => [
    index("notification_recipient").on(table.recipientId),
    index("notification_about").on(table.aboutId),
    index("notification_comment").on(table.commentId),
  ],
);

/** What still has to be sent about an entry in an inbox. Saved together with it, so none gets lost. */
export const alert = pgTable(
  "alert",
  {
    notificationId: uuid("notification_id")
      .primaryKey()
      .references(() => entity.id, cascade),
    /** The newest about it, which is what gets pushed. The entry itself may lead to something earlier. */
    reason: notificationReason().notNull(),
    byId: uuid("by_id")
      .notNull()
      .references(() => actor.id),
    commentId: uuid("comment_id").references(() => entity.id, setNull),
    /** Null when there is nothing more to push. */
    pushAt: moment("push_at"),
    attempts: integer().notNull().default(0),
    /** Devices that have it already, if it has to be tried again for others. */
    reached: uuid().array().notNull().default(sql`'{}'::uuid[]`),
    /** Null when an email was sent, or is not needed. */
    emailAt: moment("email_at"),
  },
  (table) => [
    check("alert_attempts", sql`${table.attempts} >= 0`),
    index("alert_push").on(table.pushAt),
    index("alert_email").on(table.emailAt),
  ],
);

/** Unread messages of a conversation that still have to be pushed to one person who takes part. Never an entry in an inbox. */
export const messageAlert = pgTable(
  "message_alert",
  {
    participantId: uuid("participant_id")
      .primaryKey()
      .references(() => entity.id, cascade),
    /** Null when there is nothing more to push. */
    pushAt: moment("push_at"),
    attempts: integer().notNull().default(0),
    /** Devices that have it already, if it has to be tried again for others. */
    reached: uuid().array().notNull().default(sql`'{}'::uuid[]`),
  },
  (table) => [
    check("message_alert_attempts", sql`${table.attempts} >= 0`),
    index("message_alert_push").on(table.pushAt),
  ],
);

/**
 * The text of an entity: the Yjs updates that make it up. They are merged into one row now and then.
 * A merged row takes the newest `seq`, so that every client gets it and nobody misses anything.
 */
export const bodyUpdate = pgTable(
  "body_update",
  {
    seq: bigint({ mode: "number" }).primaryKey(),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    update: bytes().notNull(),
  },
  (table) => [index("body_update_entity").on(table.entityId)],
);

/**
 * What was in the field `notes` before those records had a text. Turned into one after the update, see
 * `former-notes.service.ts`.
 */
export const formerNote = pgTable("former_note", {
  entityId: uuid("entity_id")
    .primaryKey()
    .references(() => entity.id, cascade),
  text: text().notNull(),
});

/** Which actor is behind a Yjs client. This is how the history knows who wrote what. */
export const bodyAuthor = pgTable(
  "body_author",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    clientId: bigint("client_id", { mode: "number" }).notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    /** How much of this client's writing has arrived. Reveals updates that were sent twice. */
    clock: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityId, table.clientId] })],
);

/** The history. Only the newest entry of an entity still changes, see `joins` in history.ts. */
export const entityVersion = pgTable(
  "entity_version",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    version: integer().notNull(),
    operation: operation().notNull(),
    changes: jsonb().$type<EntityVersion["changes"]>().notNull(),
    startedAt: moment("started_at").notNull(),
    endedAt: moment("ended_at").notNull(),
    data: jsonb().$type<EntityData>().notNull(),
    /** The text at the end of this entry. Null for the newest entry: that is the current text. */
    body: bytes(),
  },
  (table) => [
    check("entity_version_positive", sql`${table.version} > 0`),
    check(
      "entity_version_shape",
      sql`jsonb_typeof(${table.changes}) = 'array' and jsonb_typeof(${table.data}) = 'object'`,
    ),
    primaryKey({ columns: [table.entityId, table.version] }),
  ],
);

/**
 * Mutations already handled, so that a retry after a lost response has no second effect. Edits of a
 * body are not listed: applying them twice changes nothing.
 */
export const mutation = pgTable("mutation", {
  id: uuid().primaryKey(),
  actorId: uuid("actor_id")
    .notNull()
    .references(() => actor.id),
  /** Null when the mutation was applied. */
  rejection: text(),
  at: moment("at").notNull().defaultNow(),
});

export const feed = pgSequence("feed");

/** A single row. The epoch tells clients whether their cursor belongs to this database. */
export const feedState = pgTable(
  "feed_state",
  { epoch: uuid().primaryKey().defaultRandom() },
  () => [uniqueIndex("feed_state_single").on(sql`(true)`)],
);

/** How to reach a person's agent. */
export const agentConnection = pgTable(
  "agent_connection",
  {
    agentId: uuid("agent_id")
      .primaryKey()
      .references(() => actor.id),
    /** How it is woken. */
    provider: text().$type<AgentProvider>().notNull().default("claude"),
    /** Null for an agent that only comes by itself. */
    webhookUrl: text("webhook_url"),
    /** Has to be sent along, so it cannot be hashed, see `encryption.ts`. With some providers it is an API key. */
    webhookToken: text("webhook_token"),
    lastCalledAt: moment("last_called_at"),
    /** When it last asked what there is to do after it was called. */
    answeredAt: moment("answered_at"),
    problem: text(),
  },
  (table) => [
    check(
      "agent_connection_provider",
      sql`${table.provider} in ('claude', 'chatgpt', 'gemini', 'mistral')`,
    ),
    check(
      "agent_connection_webhook",
      sql`(${table.webhookUrl} is null) = (${table.webhookToken} is null)`,
    ),
  ],
);

/** A place from where a person lets their agent work, such as Claude Code on one computer. */
export const agentGrant = pgTable(
  "agent_grant",
  {
    id: uuid().primaryKey(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => actor.id),
    clientId: text("client_id").notNull(),
    clientName: text("client_name").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    lastUsedAt: moment("last_used_at"),
  },
  (table) => [index("agent_grant_agent").on(table.agentId)],
);

/** What a person has just agreed to. Exchanged for a grant within a minute, and only once. */
export const agentCode = pgTable("agent_code", {
  hash: text().primaryKey(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => actor.id),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text().notNull(),
  expiresAt: moment("expires_at").notNull(),
});

export const agentTokenKind = pgEnum("agent_token_kind", ["access", "refresh"]);

/** The secrets of a grant. Only their hashes. */
export const agentToken = pgTable(
  "agent_token",
  {
    hash: text().primaryKey(),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => agentGrant.id, cascade),
    kind: agentTokenKind().notNull(),
    expiresAt: moment("expires_at").notNull(),
    /** A refresh token works once. If it comes again much later, somebody has copied it. */
    usedAt: moment("used_at"),
  },
  (table) => [index("agent_token_grant").on(table.grantId)],
);

export const requestState = pgEnum("request_state", [
  "waiting",
  "called",
  "working",
  "done",
  "failed",
  "cancelled",
]);

/** A comment that calls an agent, a task assigned to one, or a run. Saved together with it, so none gets lost. */
export const agentRequest = pgTable(
  "agent_request",
  {
    entityId: uuid("entity_id")
      .primaryKey()
      .references(() => entity.id, cascade),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => actor.id),
    /** Whoever called it. Null for requests from before this was kept. */
    requestedBy: uuid("requested_by").references(() => actor.id),
    state: requestState().notNull().default("waiting"),
    attempts: integer().notNull().default(0),
    /** When to call, call again, or give up waiting for the agent. */
    dueAt: moment("due_at").notNull().defaultNow(),
    problem: text(),
    sessionUrl: text("session_url"),
    /** What it said to a run. Everything else is answered with a comment. */
    answer: text(),
    /** The task it has made for its person, because it cannot go on without them. */
    taskId: uuid("task_id").references(() => task.id, { onDelete: "set null" }),
    /** Whether it waits for that task. */
    needsYou: boolean("needs_you").notNull().default(false),
  },
  (table) => [
    check("agent_request_attempts", sql`${table.attempts} >= 0`),
    index("agent_request_due").on(table.state, table.dueAt),
    index("agent_request_task").on(table.taskId),
  ],
);

/** Which state of an entity the search knows. */
export const searchState = pgTable("search_state", {
  entityId: uuid("entity_id")
    .primaryKey()
    .references(() => entity.id, cascade),
  seq: bigint({ mode: "number" }).notNull(),
});

export const VECTOR_SIZE = 512;

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/** What the search looks through: every entity, cut into passages. */
export const passage = pgTable(
  "passage",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    /** Position in the entity. The picture itself is at -1. */
    part: integer().notNull(),
    title: text().notNull(),
    text: text().notNull(),
    words: tsvector()
      .notNull()
      .generatedAlwaysAs(
        sql`setweight(to_tsvector('german', title), 'A') || setweight(to_tsvector('english', title), 'A')
          || to_tsvector('german', text) || to_tsvector('english', text)`,
      ),
    /** The meaning, as numbers. Null until the model gets to it. */
    meaning: halfvec({ dimensions: VECTOR_SIZE }),
    /** The model could not deal with this passage. */
    failed: boolean().notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.entityId, table.part] }),
    index("passage_words").using("gin", table.words),
    index("passage_title_letters").using("gin", table.title.op("gin_trgm_ops")),
    index("passage_text_letters").using("gin", table.text.op("gin_trgm_ops")),
  ],
);
