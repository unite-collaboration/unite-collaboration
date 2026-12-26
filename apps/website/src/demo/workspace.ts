import {
  type Actor,
  addDays,
  buyerOf,
  type CreateData,
  contentOfInvoice,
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

/** The same on every visit, so that a link to a record keeps working. */
const idOf = (number: number) =>
  `00000000-0000-4000-8000-${(0x1000 + number).toString(16).padStart(12, "0")}`;

const person = (number: number, name: string): Actor => ({
  id: idOf(number),
  kind: "human",
  name,
  ownerId: null,
  disabled: false,
  photo: null,
});

/** Whoever visits the website is Robin. Everybody and everything here is made up. */
export const robin = person(1, "Robin Falk");
export const mia = person(2, "Mia Sommer");
export const jonas = person(3, "Jonas Adler");
export const nora = person(4, "Nora Lind");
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
  proposal: string;
  discussed: string;
  conversation: string;
  /** Tasks that Mia and Claude work on while somebody looks. */
  miaAt: string;
  claudeAt: string;
}

/** A small design studio, with dates around today. */
export function makeWorkspace(): { entities: Entity[]; landmarks: Landmarks } {
  const entities: Entity[] = [];
  const day = (days: number) => addDays(today(), days);
  const before = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  let count = 100;
  let position: string | null = null;

  function add<T extends EntityType>(
    type: T,
    data: CreateData<T>,
    { by = robin, hours = 200 - entities.length }: { by?: Actor; hours?: number } = {},
  ): string {
    const id = type === "settings" ? SETTINGS_ID : idOf(count++);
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
  meet("Colours with the theatre", 2, 14, theatre);
  meet("First talk about packaging", 5, 11, tea);
  const lookBack = meet("Looking back at the poster", -6, 15, theatre);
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
    parentId: string | null = null,
    projectId: string | null = null,
  ) => add("document", { title, parentId, projectId });
  const handbook = outline("Handbook");
  outline("How we work", handbook);
  const starting = outline("Starting here", handbook);
  outline("First week", starting);
  const programme = outline("Season programme", null, season);
  outline("Interview with the director", programme, season);
  outline("Paper and colours", programme, season);
  outline("Ideas for later");

  const inform = (reason: "assigned" | "commented", aboutId: string, by: Actor, hours: number) =>
    add("notification", { recipientId: robin.id, reason, aboutId, byId: by.id }, { by, hours });
  inform("commented", discussed, mia, 5);
  inform("assigned", covers, jonas, 26);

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
      category: category as "rent",
      ...(isMonthly && { rhythm: "monthly" }),
    });
  expense("Salaries", 14_200, 8, "personnel", true);
  expense("Studio rent", 1_950, 10, "rent", true);
  expense("Software", 340, 15, "software", true);
  expense("Servers", 240, 12, "software", true, true);
  expense("Consulting", 4_000, 120, "contractors", false, true);
  expense("Printer", 4_300, 34, "equipment");
  expense("Income tax", 5_200, 45, "taxes");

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
      category: "services",
      ...(isMonthly && { rhythm: "monthly" }),
    });
  planned("Online shop, final payment", 24_000, 58, bikes);
  planned("Care for the online shop", 9_500, 20, bikes, true);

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
    add("invoice", {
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
  invoice("Programme, first half", 33, 12_800, 4, theatre);

  return { entities, landmarks: { proposal, discussed, conversation, miaAt, claudeAt } };
}
