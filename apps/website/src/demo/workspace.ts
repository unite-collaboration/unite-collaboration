import {
  type Actor,
  type AgentRequest,
  addDays,
  buyerOf,
  type CreateData,
  contentOfInvoice,
  defaultCategories,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  lastPosition,
  SETTINGS_ID,
  settingsDefaults,
  withClosing,
} from "@unite/contracts";
import { today } from "@/hooks/use-today";
import { addAssets } from "./assets";
import jonasFace from "./people/jonas.webp?url";
import miaFace from "./people/mia.webp?url";
import noraFace from "./people/nora.webp?url";
import robinFace from "./people/robin.webp?url";
import {
  bullet,
  callout,
  check,
  heading,
  type Line,
  type Named,
  quote,
  step,
  text,
  writeTexts,
  writeTranscript,
} from "./texts";

/** The same on every visit, so that a link to a record keeps working. */
const idOf = (number: number) =>
  `00000000-0000-4000-8000-${(0x1000 + number).toString(16).padStart(12, "0")}`;

const person = (number: number, name: string, photo: string): Actor => ({
  id: idOf(number),
  kind: "human",
  name,
  ownerId: null,
  disabled: false,
  photo,
});

/** Whoever visits the website is Robin. Everybody and everything here is made up. */
export const robin = person(1, "Robin Falk", robinFace);
export const mia = person(2, "Mia Sommer", miaFace);
export const jonas = person(3, "Jonas Adler", jonasFace);
export const nora = person(4, "Nora Lind", noraFace);
export const claude: Actor = {
  id: idOf(5),
  kind: "agent",
  name: "Claude",
  ownerId: robin.id,
  disabled: false,
  photo: null,
};
export const actors = [robin, mia, jonas, nora, claude];

/** Records other parts of the demo point to. */
export interface Landmarks {
  automation: string;
  /** What Claude wants to know before it goes on with it. */
  question: string;
  proposal: string;
  discussed: string;
  conversation: string;
  /** What the pages of the website show: each has a text. */
  document: string;
  meeting: string;
  /** Later today. */
  talk: string;
  goal: string;
  project: string;
  company: string;
  contact: string;
  opportunity: string;
  invoice: string;
  idea: string;
  asset: string;
  /** Tasks that Mia and Claude work on while somebody looks. */
  miaAt: string;
  claudeAt: string;
}

/** A small design studio, with dates around today. */
export function makeWorkspace(): {
  entities: Entity[];
  /** What is written in them, as updates to an empty text. */
  texts: Map<string, string>;
  landmarks: Landmarks;
} {
  const entities: Entity[] = [];
  const texts = new Map<string, string>();
  const day = (days: number) => addDays(today(), days);
  const before = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  let count = 100;
  let position: string | null = null;

  function add<T extends EntityType>(
    type: T,
    data: CreateData<T>,
    {
      id: own,
      by = robin,
      hours = 200 - entities.length,
    }: { id?: string; by?: Actor; hours?: number } = {},
  ): string {
    const id = own ?? (type === "settings" ? SETTINGS_ID : idOf(count++));
    const at = before(hours);
    const isPlaced = "position" in entityDefinitions[type].defaults;
    if (isPlaced) position = lastPosition(position ? [position] : []);
    const whole = {
      ...entityDefinitions[type].defaults,
      ...(isPlaced && { position }),
      ...data,
    } as EntityData;
    entities.push({
      id,
      type,
      version: 1,
      createdBy: by.id,
      createdAt: at,
      updatedBy: by.id,
      updatedAt: at,
      deleted: false,
      data: withClosing(type, whole, at),
    });
    return id;
  }

  const own: EntityDataByType["settings"] = {
    ...settingsDefaults,
    nextProposalNumber: 27,
    nextInvoiceNumber: 34,
    companyName: "Studio Example",
    companyAddress: "Sample Street 1\n1010 Vienna",
    vatId: "ATU12345678",
    iban: "AT61 1904 3002 3457 3201",
  };
  add("settings", own);

  const theatre = add("company", { name: "Lumen Theatre", kind: "customer" });
  const press = add("company", { name: "Paper Boat Press", kind: "customer" });
  const bikes = add("company", { name: "Tidewater Bikes", kind: "customer" });
  const tea = add("company", { name: "Moss & Fern Tea", kind: "lead" });
  const kites = add("company", { name: "Kite Energy", kind: "lead" });

  const regulars = add("goal", {
    title: "Half of what we earn comes from regular customers",
    status: "active",
    measuredBy: "Payments of the last twelve months",
    summary: "38 of 100 euros, up from 31 in spring.",
    targetOn: day(190),
    ownerId: robin.id,
  });
  const season = add("project", {
    name: "Season programme",
    icon: "🎭",
    goalId: regulars,
    status: "active",
    companyId: theatre,
    ownerId: mia.id,
    dueOn: day(24),
  });
  const shop = add("project", {
    name: "Online shop",
    icon: "🚲",
    status: "active",
    companyId: bikes,
    ownerId: jonas.id,
    dueOn: day(41),
  });
  const covers = add("project", {
    name: "Cover series",
    status: "active",
    companyId: press,
    ownerId: robin.id,
    dueOn: day(12),
  });
  add("project", {
    name: "Shop window",
    status: "planned",
    companyId: tea,
    ownerId: nora.id,
    dueOn: day(66),
  });
  const studio = add("project", {
    name: "Our own website",
    status: "planned",
    ownerId: robin.id,
    dueOn: day(80),
  });
  add("project", {
    name: "Lobby signs",
    status: "paused",
    companyId: theatre,
    ownerId: nora.id,
  });
  add("project", { name: "Festival poster", status: "done", companyId: theatre, ownerId: mia.id });
  add("project", { name: "Bike catalogue", status: "done", companyId: bikes, ownerId: jonas.id });

  add("task", {
    title: "Ask the printer about recycled paper",
    status: "inbox",
    projectId: season,
  });
  add("task", { title: "Idea: postcards for the opening night", status: "inbox" });
  const discussed = add("task", {
    title: "Choose three directions for the cover series",
    status: "next",
    projectId: covers,
    assigneeId: robin.id,
    dueOn: day(1),
  });
  for (const [title, status] of [
    ["Collect covers we like", "done"],
    ["Try them with the first title", "next"],
    ["Print them in their real size", "next"],
  ] as const) {
    add("task", { title, status, parentId: discussed, assigneeId: robin.id });
  }
  const miaAt = add("task", {
    title: "Set the type for the programme",
    status: "next",
    projectId: season,
    assigneeId: mia.id,
    dueOn: day(4),
  });
  add("task", {
    title: "Take pictures of the new city bike",
    status: "next",
    projectId: shop,
    assigneeId: jonas.id,
    dueOn: day(-1),
  });
  const claudeAt = add("task", {
    title: "Summarise the interviews with customers",
    status: "next",
    projectId: shop,
    assigneeId: claude.id,
    dueOn: day(0),
  });
  add("task", {
    title: "Approval of the colours",
    status: "waiting",
    projectId: season,
    assigneeId: mia.id,
    waitingFor: "Ida at the theatre",
    dueOn: day(2),
  });
  add("task", {
    title: "Texts from the publisher",
    status: "waiting",
    waitingFor: "Tom",
    projectId: covers,
    assigneeId: robin.id,
  });
  add("task", { title: "Learn letterpress", status: "someday", assigneeId: nora.id });
  add("task", {
    title: "Redraw our own logo",
    status: "someday",
    projectId: studio,
    assigneeId: robin.id,
  });
  add("task", {
    title: "Send the first sketches",
    status: "done",
    projectId: covers,
    assigneeId: robin.id,
  });
  add("task", {
    title: "Compare three shop systems",
    status: "done",
    projectId: shop,
    assigneeId: claude.id,
  });

  add("task", {
    title: "Write the offer for the tea shop window",
    status: "next",
    assigneeId: robin.id,
    dueOn: day(-2),
  });
  add("task", {
    title: "Call the bookbinder",
    status: "next",
    projectId: covers,
    assigneeId: robin.id,
    dueOn: day(0),
  });
  for (const [title, status, dueIn, actor, projectId] of [
    ["Photos of the ensemble", "next", 8, nora, season],
    ["Texts for the five posters", "next", 2, claude, season],
    ["Checkout on small screens", "next", 3, jonas, shop],
    ["Test the shop with real customers", "next", 9, nora, shop],
    ["Bring the old prints to the archive", "done", -3, robin, null],
    ["Invoice for the first half", "done", -2, robin, season],
    ["Move the shop to its new address", "done", -4, jonas, shop],
  ] as const) {
    add("task", { title, status, dueOn: day(dueIn), assigneeId: actor.id, projectId });
  }
  add("task", {
    title: "Prepare the talk with the theatre",
    status: "next",
    assigneeId: robin.id,
    dueOn: day(0),
  });

  const meet = (title: string, days: number, hour: number, companyId: string | null) => {
    const startsAt = new Date(`${day(days)}T00:00:00`);
    startsAt.setHours(hour);
    return add("meeting", { title, startsAt: startsAt.toISOString(), companyId });
  };
  meet("Weekly", 1, 9, null);
  const signing = meet("Contract with the publisher", 0, 16, press);
  add("attendee", { meetingId: signing, actorId: robin.id });
  meet("Colours with the theatre", 2, 14, theatre);
  meet("First talk about packaging", 5, 11, tea);
  const lookBack = meet("Looking back at the poster", -6, 15, theatre);
  const kickOff = meet("Next season, first talk", -1, 10, theatre);
  const ida = add("contact", {
    name: "Ida Brandt",
    role: "Director",
    companyId: theatre,
    email: "ida@example.org",
  });
  const tom = add("contact", {
    name: "Tom Hale",
    role: "Publisher",
    companyId: press,
    email: "tom@example.org",
  });
  const lea = add("contact", {
    name: "Lea Moor",
    role: "Owner",
    companyId: tea,
    email: "lea@example.org",
  });

  const idea = (title: string, need: string) => add("idea", { title, need, product: "Studio" });
  const kit = idea("A small kit of templates", "Customers want to change little things themselves");
  const samples = idea("Paper samples by post", "Colours look different on a screen");
  const heard = (
    statement: string,
    contactId: string,
    companyId: string,
    about: string,
    meetingId: string | null = null,
  ) => {
    const id = add("feedback", { statement, contactId, companyId, meetingId, saidOn: day(-6) });
    add("reference", { fromId: about, toId: id });
  };
  heard("We needed you for every new date on the poster.", ida, theatre, kit, lookBack);
  heard("I would like to do the small banners myself.", lea, tea, kit);
  heard("On paper, the green was a surprise.", tom, press, samples);

  add(
    "comment",
    { targetId: discussed, body: "The second one is my favourite. Is it too quiet?" },
    {
      by: mia,
      hours: 5,
    },
  );

  const conversation = add("conversation", { name: "Studio" }, { by: mia, hours: 30 });
  for (const { id } of [robin, mia, jonas]) {
    // Robin has read everything.
    const readAt = id === robin.id ? before(0) : null;
    add("participant", { conversationId: conversation, actorId: id, readAt });
  }
  const say = (by: Actor, hours: number, body: string) =>
    add("message", { conversationId: conversation, body }, { by, hours });
  say(jonas, 3, "The keys for the new studio are here.");
  say(mia, 2.9, "Wonderful! Shall we have a look at it tomorrow, after the weekly?");
  say(robin, 2.8, "I am in. I bring the coffee.");

  /** Between two people, without a name. */
  const alone = (who: Actor, ...lines: [Actor, number, string][]) => {
    const conversationId = add("conversation", { name: "" }, { by: who, hours: 60 });
    for (const { id } of [robin, who]) {
      const readAt = id === robin.id ? before(0) : null;
      add("participant", { conversationId, actorId: id, readAt });
    }
    for (const [by, hours, body] of lines) add("message", { conversationId, body }, { by, hours });
  };
  alone(
    mia,
    [mia, 6, "Ida just called. She loves the idea with the five colours!"],
    [robin, 5.9, "Then let us print them this week."],
    [mia, 5.8, `On it: [Set the type for the programme](unite:task/${miaAt})`],
  );
  alone(nora, [nora, 27, "The tea shop has a wonderful window. I took some pictures for you."]);

  const deal = (
    name: string,
    stage: CreateData<"opportunity">["stage"],
    companyId: string,
    euros: number,
    closes: number,
    owner: Actor,
    nextStep?: string,
  ) => {
    const id = add("opportunity", {
      name,
      stage,
      companyId,
      amount: euros * 100,
      closesOn: day(closes),
      ownerId: owner.id,
      ...(stage === "lost" && { lostReason: "They built the stand themselves" }),
    });
    if (nextStep) {
      add("task", {
        title: nextStep,
        status: "next",
        assigneeId: owner.id,
        aboutId: id,
        dueOn: day(3),
      });
    }
    return id;
  };
  deal("Packaging for winter teas", "lead", tea, 8_400, 50, nora, "Send two examples");
  deal("Annual report", "lead", kites, 14_000, 62, jonas);
  deal("Brand for the charging stations", "qualified", kites, 26_500, 38, robin, "Ask who decides");
  const next = deal(
    "Next season",
    "proposal",
    theatre,
    18_900,
    16,
    mia,
    "Go through the proposal with Ida",
  );
  deal("Children's books", "negotiation", press, 11_200, 9, robin);
  deal("Service manual", "won", bikes, 6_800, -6, jonas);
  deal("Trade fair stand", "lost", kites, 31_000, -20, robin);

  const about = (id: string, data: Partial<EntityDataByType["opportunity"]>) => {
    const deal = entities.find((entity) => entity.id === id);
    if (deal) deal.data = { ...deal.data, ...data } as EntityData;
  };
  about(next, {
    probability: 80,
    contactId: ida,
    trigger: "The season begins in autumn",
    summary:
      "Ida loves the idea with the five colours. The proposal is ready, and she decides alone. Only the paper is still open.",
  });
  add("opportunity_contact", {
    opportunityId: next,
    contactId: ida,
    roles: ["champion", "decider"],
  });

  const proposal = add("proposal", {
    title: "Next season",
    status: "draft",
    companyId: theatre,
    opportunityId: next,
    validUntil: day(30),
    discount: 5,
  });
  const offer = entities.find(({ id }) => id === proposal);
  if (offer) offer.data = { ...offer.data, number: 26 } as EntityData;
  const item = (title: string, quantity: number, unit: string, euros: number, taxRate = 20) =>
    add("line_item", {
      proposalId: proposal,
      title,
      quantity,
      unit,
      unitPrice: euros * 100,
      taxRate,
    });
  item("Concept and key visual", 6, "days", 960);
  item("Programme, 48 pages", 48, "pages", 85);
  item("Posters", 5, "pieces", 640);

  const outline = (
    title: string,
    icon = "",
    parentId: string | null = null,
    projectId: string | null = null,
  ) => add("document", { title, icon, parentId, projectId });
  const handbook = outline("Handbook", "📘");
  const howWeWork = outline("How we work", "🤝", handbook);
  const starting = outline("Starting here", "👋", handbook);
  outline("First week", "", starting);
  const programme = outline("Season programme", "🎭", null, season);
  const interview = outline("Interview with the director", "", programme, season);
  const paper = outline("Paper and colours", "🎨", programme, season);
  outline("Ideas for later", "💡");

  const inform = (reason: "assigned" | "commented", aboutId: string, by: Actor, hours: number) =>
    add("notification", { recipientId: robin.id, reason, aboutId, byId: by.id }, { by, hours });
  inform("commented", discussed, mia, 5);
  inform("assigned", covers, jonas, 26);

  for (const { id, ...data } of defaultCategories) add("category", data, { id, hours: 200 });
  const categoryOf = (kind: "income" | "expense", title: string) =>
    defaultCategories.find((each) => each.kind === kind && each.title === title)?.id ?? null;

  const expense = (
    title: string,
    euros: number,
    due: number,
    category: string,
    isMonthly = false,
    isForecast = false,
  ) =>
    add("expense", {
      isForecast,
      title,
      amount: euros * 100,
      dueOn: day(due),
      categoryId: categoryOf("expense", category),
      ...(isMonthly && { rhythm: "monthly" }),
    });
  expense("Salaries", 9_800, 8, "Personnel", true);
  expense("Studio rent", 1_950, 10, "Rent", true);
  expense("Software", 340, 15, "Software", true);
  expense("Servers", 240, 12, "Software", true, true);
  expense("Consulting", 4_000, 120, "Contractors", false, true);
  expense("Printer", 4_300, 34, "Equipment");
  expense("Income tax", 5_200, 45, "Taxes");

  const planned = (
    title: string,
    euros: number,
    due: number,
    companyId: string,
    isMonthly = false,
  ) =>
    add("income", {
      title,
      amount: euros * 120,
      tax: euros * 20,
      dueOn: day(due),
      companyId,
      categoryId: categoryOf("income", "Services"),
      ...(isMonthly && { rhythm: "monthly" }),
    });
  planned("Online shop, final payment", 24_000, 58, bikes);
  planned("Care for the online shop", 6_900, 20, bikes, true);
  planned("Care for the brand", 4_200, 12, press, true);

  // What has come and gone this year already.
  for (let ago = 1; ago <= 11; ago++) {
    const paidOn = day(-ago * 30);
    const paid = (type: "income" | "expense", title: string, euros: number, category: string) =>
      add(type, {
        title,
        amount: euros * (type === "income" ? 120 : 100),
        ...(type === "income" && { tax: euros * 20 }),
        dueOn: paidOn,
        paidOn,
        categoryId: categoryOf(type, category),
      });
    paid(
      "income",
      ["Care and small things", "Posters", "Brand"][ago % 3] ?? "",
      9_400 + ((ago * 37) % 11) * 900,
      "Services",
    );
    paid("expense", "Salaries", 9_800, "Personnel");
    paid("expense", "Studio rent", 1_950, "Rent");
    if (ago % 3 === 0) paid("expense", "Paper and prints", 1_400, "Equipment");
  }

  /** Issued already, with what the customer has. */
  const invoice = (
    title: string,
    number: number,
    euros: number,
    ago: number,
    companyId: string,
  ) => {
    const company = entities.find(({ id }) => id === companyId)
      ?.data as EntityDataByType["company"];
    const item = { ...entityDefinitions.line_item.defaults, title, unitPrice: euros * 100 };
    const data: EntityDataByType["invoice"] = {
      ...entityDefinitions.invoice.defaults,
      title,
      companyId,
      servedFrom: day(-ago - 7),
    };
    const issued = contentOfInvoice({
      invoice: data,
      items: [{ ...item, invoiceId: "", position: "a0", taxRate: 20 }],
      settings: own,
      buyer: buyerOf({ ...company, address: "Sample Street 2\n1010 Vienna" }, undefined),
      advances: [],
    });
    return add("invoice", {
      ...data,
      number: String(number),
      status: "issued",
      issuedOn: day(-ago),
      sentOn: day(-ago),
      dueOn: day(14 - ago),
      issued,
    } as CreateData<"invoice">);
  };
  invoice("Cover series, first half", 32, 9_600, 17, press);
  const billed = invoice("Programme, first half", 33, 12_800, 4, theatre);

  // What came of the first talk, and what was said there.
  const robinThere = add("attendee", { meetingId: kickOff, actorId: robin.id });
  const miaThere = add("attendee", { meetingId: kickOff, actorId: mia.id });
  const idaThere = add("attendee", { meetingId: kickOff, contactId: ida });
  const talk = entities.find(({ id }) => id === kickOff);
  if (talk) {
    talk.data = {
      ...talk.data,
      type: "external",
      status: "debriefed",
      location: "Lumen Theatre",
      projectId: season,
    } as EntityData;
  }
  const cameOf = (title: string, actor: Actor, due: number, at: number, status = "next") => {
    const id = add("task", {
      title,
      status: status as "next",
      projectId: season,
      assigneeId: actor.id,
      dueOn: day(due),
    });
    add("reference", { kind: "source", fromId: id, toId: kickOff, at });
    return id;
  };
  add("reference", { kind: "source", fromId: next, toId: kickOff, at: 498 });
  const proof = cameOf("Print the green on three papers", mia, 6, 312);
  cameOf("Send Ida the dates for the photos", robin, 1, 655);
  cameOf("Count the pages of last year", claude, -1, 498, "done");
  const wish = add("feedback", {
    statement: "People keep the programme. It has to look good on a shelf.",
    contactId: ida,
    companyId: theatre,
    meetingId: kickOff,
    at: 201,
    saidOn: day(-1),
    important: true,
  });
  add("reference", { fromId: samples, toId: wish });

  const transcript = add("transcript", { meetingId: kickOff });
  const said = (at: number, who: string, words: string) => ({
    at,
    speaker: { [robinThere]: "Robin Falk", [miaThere]: "Mia Sommer" }[who] ?? "Ida Brandt",
    attendeeId: who,
    text: words,
  });
  texts.set(
    transcript,
    writeTranscript([
      said(4, robinThere, "Thank you for having us, Ida. How did the last season end for you?"),
      said(11, idaThere, "Full house on nine evenings out of ten. We are still a little tired."),
      said(19, miaThere, "That is the best kind of tired. What should be different this time?"),
      said(
        27,
        idaThere,
        "The programme. Last year it felt like a leaflet, and I would like people to keep it.",
      ),
      said(
        201,
        idaThere,
        "People keep the programme. It has to look good on a shelf, next to the ones before.",
      ),
      said(214, miaThere, "Then the spine matters as much as the cover. I like that."),
      said(
        312,
        miaThere,
        "The green from the poster looks different on every paper. I will print it on three of them.",
      ),
      said(326, idaThere, "Please do. On the last one it was almost blue."),
      said(498, robinThere, "How many pages did you have last year?"),
      said(503, idaThere, "Forty, I think. We need about eight more for the interviews."),
      said(655, idaThere, "When will you take the pictures? The ensemble is here until the 20th."),
      said(663, robinThere, "I will send you three dates tomorrow."),
      said(1_240, miaThere, "And the posters: one motif, or one for each play?"),
      said(
        1_251,
        idaThere,
        "One idea, five colours. I want to recognise us from across the street.",
      ),
    ]),
  );

  const named = (id: string, title: string, entity: string): Named => ({ entity, id, title });
  const write = (id: string, ...lines: Line[]) => texts.set(id, writeTexts({ notes: lines }));
  const idaNamed = named(ida, "Ida Brandt", "contact");
  const seasonNamed = named(season, "Season programme", "project");

  // What Claude has learned about Ida in the first talk.
  const talkNamed = named(kickOff, "Next season, first talk", "meeting");
  write(
    ida,
    text(["Learned in ", talkNamed, ":"]),
    bullet("Decides alone, by the end of next week"),
    bullet("Keeps every programme on a shelf"),
    bullet("Wants to feel the paper first"),
  );
  const contact = entities.find(({ id }) => id === ida);
  if (contact) [contact.updatedBy, contact.updatedAt] = [claude.id, before(20)];

  texts.set(
    kickOff,
    writeTexts({
      preparation: [
        check("What was good about the last season?", true),
        check("Pages, size and paper of the programme", true),
        check("Who decides, and by when?", true),
      ],
      notes: [
        bullet("Nine evenings out of ten were sold out"),
        bullet("The programme should be something people **keep**"),
        bullet(["Green: compare on paper, see ", named(paper, "Paper and colours", "document")]),
        bullet("One motif in five colours for the posters"),
      ],
      result: [
        text([
          "The programme becomes a small book with a spine: **48 pages** instead of 40 [08:18]. ",
          idaNamed,
          " decides alone, by the end of next week.",
        ]),
        heading("Decided", 3),
        bullet("One motif, five colours [20:51]"),
        bullet("Photos before the ensemble leaves [10:55]"),
        heading("Still open", 3),
        bullet("Which paper keeps the green? [05:12]"),
      ],
    }),
  );
  write(
    programme,
    text([
      "Everything about the programme of ",
      named(theatre, "Lumen Theatre", "company"),
      " for the next season. The project is ",
      seasonNamed,
      ".",
    ]),
    callout(
      "🎯",
      "violet",
      "People should **keep** it: it stands on a shelf, next to the ones before.",
    ),
    heading("What it is"),
    bullet("48 pages with a spine, 16 × 23 cm"),
    bullet("One motif in five colours, one for each play"),
    bullet("An interview with the director in the middle"),
    heading("Before it goes to the printer"),
    check("Text of all five plays", true),
    check("Interview with the director", true),
    check(["Colours approved by ", idaNamed]),
    check("Photos of the ensemble"),
    heading("Open question"),
    quote("Does the green still look like our green on uncoated paper?"),
    text([
      "Mia prints it on three papers, see ",
      named(proof, "Print the green on three papers", "task"),
      ". Until then, the cover stays as it is.",
    ]),
  );
  write(
    interview,
    heading("“I want people to hear the paper”"),
    text([
      "A talk with ",
      idaNamed,
      ", director of the Lumen Theatre, before the first rehearsal.",
    ]),
    quote("A theatre is the only place where two hundred people agree to be quiet together."),
    text("**What is the new season about?** Leaving. Every play begins with somebody at a door."),
    text("**And how does it end?** With somebody who stays. We needed that."),
  );
  write(
    paper,
    text("Three papers, one green. All of them printed on the same day, by the same people."),
    step("**Coated:** bright, but it shines like a magazine"),
    step("**Uncoated:** warm, and the green turns towards blue"),
    step("**Recycled:** a little grey, and everybody wants to touch it"),
    callout("💡", "amber", "Look at all three in daylight, not under the lamp in the studio."),
  );
  write(
    handbook,
    text("How this studio works. Everybody can change it, and should."),
    callout("🌱", "green", "If you had to ask, write down the answer here."),
  );
  write(
    howWeWork,
    heading("Four habits"),
    step("What is agreed becomes a task, with one name and one day"),
    step("What we learn from customers goes into feedback, in their words"),
    step("Meetings have a result, or they were none"),
    step("Claude may prepare anything, and decides nothing"),
  );
  write(
    starting,
    text("Welcome! Three things for your first morning."),
    check("Coffee"),
    check("Keys"),
    check("Say hello to everybody"),
  );
  write(
    discussed,
    text("Ten titles, one look. Choose three that work as a series, not only alone."),
    bullet("They have to be readable as a small picture in a shop"),
    bullet("One colour each, from the palette of the publisher"),
  );
  write(
    season,
    text([
      "The third season we do for them. The plan is in ",
      named(programme, "Season programme", "document"),
      ".",
    ]),
  );
  write(
    proposal,
    text(
      "Dear Ida, thank you for the good talk. This is what we would do for the next season, and what it costs.",
    ),
  );
  add(
    "comment",
    { targetId: programme, body: "I would open with the interview. It is the best text we have." },
    { by: mia, hours: 3 },
  );

  for (const [name, targetId, size, mimeType] of [
    ["Contract Lumen Theatre.pdf", season, 412_000, "application/pdf"],
    ["Texts of all five plays.docx", programme, 88_000, "application/msword"],
    ["Costs of printing.xlsx", season, 31_000, "text/csv"],
    ["First talk with the publisher.pdf", covers, 96_000, "application/pdf"],
  ] as const) {
    add("file", { name, targetId, size, mimeType, hash: "0".repeat(64) });
  }

  // What has a text was worked on lately, by different people.
  const lately = [mia, robin, jonas, claude];
  for (const [index, id] of [
    programme,
    kickOff,
    paper,
    interview,
    howWeWork,
    season,
    next,
  ].entries()) {
    const entity = entities.find((each) => each.id === id);
    if (!entity) continue;
    entity.updatedAt = before(1 + index * 5);
    entity.updatedBy = (lately[index % lately.length] ?? robin).id;
  }

  const prepare = add("automation", {
    title: "Prepare meetings",
    occasion: "before_meeting",
    startsItself: true,
  });
  write(
    prepare,
    bullet("Read what the meeting is about, who takes part, and what came of the last one."),
    bullet("Find open tasks, projects and opportunities that belong to it."),
    bullet("Write a short agenda into its preparation, and link everything you name."),
  );
  const debrief = add("automation", {
    title: "Debrief meetings",
    occasion: "after_meeting",
  });
  write(
    debrief,
    bullet("Write down the decisions in the result, each with the time at which it was said."),
    bullet("Make a task of everything somebody has promised, with who does it and until when."),
  );
  const bills = add("automation", {
    title: "Record incoming invoices",
    occasion: "schedule",
    weekdays: [1],
    time: "08:00",
    startsItself: true,
  });
  write(
    bills,
    text("Look through my mailbox for invoices we have received since the last time."),
    bullet("Record each one as an expense, and attach the PDF."),
    bullet("Leave out what is there already."),
  );
  const sort = add("automation", {
    title: "Sort in files",
    occasion: "on_create",
    recordType: "file",
    startsItself: true,
  });
  write(
    sort,
    bullet("Read the file and find out what it is."),
    bullet("Attach it to the project or the company it belongs to."),
    bullet("If it is a bill to us, record it as an expense and attach the file."),
  );
  const split = add("automation", { title: "Break into steps", recordType: "task" }, { by: mia });
  write(split, text("Make a subtask of each step, in the order in which they have to be done."));
  const present = add("automation", { title: "Make a deck", recordType: "document" });
  write(
    present,
    bullet("Read the document, and what it links to."),
    bullet("Make a story deck of it, one thought on each slide."),
    bullet("Look at every page, and shorten what does not fit."),
  );
  const subjects = { programme, interview, season, ida, finalOn: day(-2) };
  const deck = addAssets(add, { ...subjects, by: claude });
  /** What Claude did, the way the server would have noted it. */
  const ran = (
    automationId: string,
    aboutId: string | null,
    hours: number,
    request: Pick<AgentRequest, "answer" | "taskId" | "needsYou">,
  ) => {
    const id = add("run", { automationId, aboutId, byItself: true }, { hours });
    const run = entities.find((each) => each.id === id);
    if (run) {
      run.request = {
        agentId: claude.id,
        state: "done",
        problem: null,
        sessionUrl: null,
        ...request,
      };
    }
  };
  ran(prepare, kickOff, 25, {
    answer: "The agenda is in the preparation: five plays, one look, and what the paper costs.",
  });
  ran(bills, null, 170, { answer: "Two new invoices, both recorded with their PDF." });
  const question = add(
    "task",
    {
      title: "Which invoices shall I record?",
      status: "next",
      assigneeId: robin.id,
      aboutId: bills,
      dueOn: day(0),
    },
    { by: claude, hours: 2 },
  );
  write(
    question,
    text("I have found three invoices that are not here yet. Untick what you do not want."),
    check("Paper for the programme, 1,240 euros, due in two weeks", true),
    check("Software for one year, 340 euros, paid by card", true),
    check("Repair of the printer, 180 euros, due on Friday", true),
  );
  ran(bills, null, 2, {
    answer: "I have found three invoices that are not here yet.",
    taskId: question,
    needsYou: true,
  });

  return {
    entities,
    texts,
    landmarks: {
      asset: deck,
      automation: bills,
      question,
      proposal,
      discussed,
      conversation,
      miaAt,
      claudeAt,
      document: programme,
      meeting: kickOff,
      talk: signing,
      goal: regulars,
      project: season,
      company: theatre,
      contact: ida,
      opportunity: next,
      invoice: billed,
      idea: kit,
    },
  };
}
