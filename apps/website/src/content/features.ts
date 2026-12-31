import type { PieceName } from "../demo/demo";

export type Tone = "violet" | "rose" | "amber" | "emerald";

/** What there is to see next to the words: a picture, a part of the app that works, or something of the system, drawn. */
export type Sight =
  | { shot: string; alt: string }
  /** Of a phone, there is room for the upper part, or for the lower one with its tabs. */
  | { phone: string; alt: string; isLower?: boolean }
  | { piece: PieceName; label: string; height: string }
  | { native: "island" | "lock" | "widget" | "dictation" };

export interface Part {
  title: string;
  text: string;
  sight: Sight;
  /** Over the whole width, with the words above. */
  isWide?: boolean;
}

export interface Feature {
  slug: string;
  /** In lists and in the address bar. */
  name: string;
  label: string;
  tone: Tone;
  title: string;
  /** For search engines, and below the title. */
  description: string;
  shot: string;
  shotAlt: string;
  parts: Part[];
  /** Small things worth knowing, in a few words each. */
  also: string[];
  /** In the docs, without `/docs/`. */
  docs: string;
}

export const features: Feature[] = [
  {
    slug: "meetings",
    name: "Meetings",
    label: "Record, understand, act",
    tone: "violet",
    title: "Meetings that never leave your device",
    description:
      "Record on a Mac, iPhone or iPad. unite writes down who said what, in 25 European languages, without a bot and without a cloud.",
    shot: "mac-transcript",
    shotAlt: "The transcript of a meeting with the names of everybody who spoke",
    parts: [
      {
        title: "Around the camera of your Mac",
        text: "While unite listens, it says so, in every app. Point at it to pause or to end. It hears your microphone and what the call plays, and no bot joins anybody's meeting.",
        sight: { native: "island" },
      },
      {
        title: "On the lock screen",
        text: "Put the phone on the table. A recording starts without unlocking, and the lock screen and the Dynamic Island show how long it has been.",
        sight: { native: "lock" },
      },
      {
        title: "Start with one press",
        text: "From a widget, the control center or the action button. The recording finds the meeting that is going on.",
        sight: { native: "widget" },
      },
      {
        title: "Speak instead of typing",
        text: "On a Mac, press the globe key in any app and talk. What you said appears where the cursor is, understood on your device.",
        sight: { native: "dictation" },
      },
      {
        title: "A result with proof",
        text: "Write down what was decided, or let your agent draft it. A time in the text leads to the second it was said, and tasks remember the meeting they come from.",
        sight: {
          shot: "mac-meeting",
          alt: "The result of a meeting, with times that lead into the transcript",
        },
        isWide: true,
      },
    ],
    also: [
      "Preparation, notes and result, each in its own place",
      "Name a voice once, and it is recognised next time",
      "Goes on hours later, in the same transcript",
      "Correct or delete anything that was said, for good",
      "Reads transcripts of other tools as well",
    ],
    docs: "using/meetings/",
  },
  {
    slug: "tasks",
    name: "Tasks and projects",
    label: "Plan and finish",
    tone: "rose",
    title: "Tasks that move when you do",
    description:
      "Boards, dates, subtasks and projects that react at once, with or without a connection, for people and agents alike.",
    shot: "mac-tasks",
    shotAlt: "A board of tasks, with two people at work in it",
    parts: [
      {
        title: "See who is on it",
        text: "A ring around a card means that somebody is there right now. Orange is always an agent.",
        sight: { piece: "comments", label: "A task with comments", height: "h-[26rem]" },
      },
      {
        title: "Your day on one page",
        text: "What is late, what is due and whom you meet. When it is empty, you are done.",
        sight: { phone: "iphone-today", alt: "Today on an iPhone: three tasks and a meeting" },
      },
      {
        title: "Projects that show how far they are",
        text: "Every project counts its tasks by itself. A goal does the same with its projects.",
        sight: { piece: "projects", label: "Projects", height: "h-[30rem]" },
        isWide: true,
      },
      {
        title: "By date, without a calendar",
        text: "Today, the next seven days, later. Drag a task to another day, and that is all the planning.",
        sight: { shot: "mac-days", alt: "Tasks by date" },
        isWide: true,
      },
    ],
    also: [
      "Tasks that come again when they are done",
      "Waiting for somebody, and when to ask again",
      "Goals, ideas and what customers said, all connected",
      "Lists with their filters, to keep",
      "⌘Z takes back every change",
    ],
    docs: "using/tasks-and-lists/",
  },
  {
    slug: "documents",
    name: "Documents",
    label: "Write together",
    tone: "amber",
    title: "Documents everybody writes at once",
    description:
      "A calm editor for wikis and notes. Everybody types at the same time, online or offline, and nobody overwrites anybody.",
    shot: "mac-document",
    shotAlt: "A document with a callout, a checklist and links to a customer and a project",
    parts: [
      {
        title: "Everything has a place",
        text: "Documents inside of documents, as deep as you like. Your favorites and what you used last are next to them.",
        sight: { shot: "mac-documents", alt: "The outline of all documents" },
        isWide: true,
      },
      {
        title: "Mention anything",
        text: "A task, a customer or a colleague in the middle of a sentence. It shows its state, opens with one tap, and knows where it was mentioned.",
        sight: { phone: "iphone-document", alt: "A document on an iPhone" },
      },
      {
        title: "Find it, even in a picture",
        text: "One search for everything: texts, transcripts, PDFs and the words in photos. It also finds what is only similar, with a model on your own server.",
        sight: { shot: "mac-search", alt: "The search, with matches of all kinds" },
      },
    ],
    also: [
      "A history that says who wrote what, and brings it back",
      "Comments on single paragraphs",
      "Pictures, PDFs and any other file",
      "Every record has a text like this: tasks, deals, projects",
      "30 days in the trash before anything is gone",
    ],
    docs: "using/documents/",
  },
  {
    slug: "assets",
    name: "Assets",
    label: "PDFs in your own look",
    tone: "rose",
    title: "From a record to a finished PDF",
    description:
      "Decks, proposals, posters, agendas and invoices, made from what is in unite already. Always in your look, and always the same.",
    shot: "mac-assets",
    shotAlt: "Six finished PDFs: a card, a programme, a poster, a guide, a one-pager and a deck",
    parts: [
      {
        title: "It begins with the record",
        text: "A deck starts with a slide for each heading of the document, an agenda with the attendees and the day. Change what you like, and the pages follow while you type.",
        sight: {
          shot: "mac-made",
          alt: "A document, with the deck that was made from it beside its text",
        },
        isWide: true,
      },
      {
        title: "Or your agent does it",
        text: "It reads the record, chooses a template, fills it in and looks at every page. No AI draws anything: the layout always comes from the template.",
        sight: { shot: "mac-asset", alt: "A finished deck, made by Claude" },
      },
      {
        title: "Never smaller, never cut",
        text: "If a text is too long for its place, unite says so at the field. So nothing ever leaves with half a sentence.",
        sight: { phone: "iphone-asset", alt: "A deck on an iPhone" },
      },
    ],
    also: [
      "More than a hundred templates in two design systems",
      "Templates and design systems of your own, written by you or your agent",
      "Your logo and your colour on every proposal and invoice",
      "Any number for each record, and variants with one click",
      "Finalize one, and it stays exactly as your customer has it",
      "The code of a template runs shut off from everything else",
    ],
    docs: "using/assets/",
  },
  {
    slug: "chat",
    name: "Team chat",
    label: "Talk where the work is",
    tone: "violet",
    title: "Your team chat lives next to the work",
    description:
      "Write to one person or a group, right beside your tasks, documents and customers. No second app, and no links that only say where to look.",
    shot: "mac-messages",
    shotAlt: "Messages with people and groups on the left, and a conversation in a group",
    parts: [
      {
        title: "Try it: write to the studio",
        text: "Type @ and a few letters, and a task, a document or a customer becomes part of your sentence. It always has the title of today, and one click opens it. Mia writes back, prepared for this page.",
        sight: { piece: "messages", label: "A conversation in a group", height: "h-[34rem]" },
        isWide: true,
      },
      {
        title: "What belongs to the work stays there",
        text: "Every task, document and customer has comments of its own. So the reason for a decision is still there when the chat has long moved on.",
        sight: { piece: "comments", label: "Comments on a task", height: "h-[30rem]" },
      },
      {
        title: "You hear of it, wherever you are",
        text: "A new message appears on your phone and your Mac, and you answer it right there. If you are reading along already, nothing rings. What mentions you is also in your inbox, until you have dealt with it.",
        sight: { shot: "mac-inbox", alt: "The inbox with a comment and an assignment" },
      },
    ],
    also: [
      "Click a name and write, there is nothing to set up",
      "Only those who take part can read it",
      "Write @claude, or whatever yours is called, and your agent replies in the conversation",
      "Reply to one message, change your own, or delete it",
      "Pictures and files, dropped or pasted",
      "Reads and writes offline, and sends when you are back",
      "On your own server, like everything else",
    ],
    docs: "using/conversations/",
  },
  {
    slug: "crm",
    name: "Customers",
    label: "From talk to signature",
    tone: "amber",
    title: "A CRM that knows what happened",
    description:
      "Companies, contacts, deals and proposals, next to the meetings and the work. Nobody has to copy anything.",
    shot: "mac-opportunities",
    shotAlt: "Deals on a board, from the first contact to won",
    parts: [
      {
        title: "Drag it to won",
        text: "Each stage adds itself up. A deal without a next step says so.",
        sight: { piece: "pipeline", label: "Deals on a board", height: "h-[27rem]" },
        isWide: true,
      },
      {
        title: "All about one customer",
        text: "Projects, deals, meetings, open invoices and what they said, on one page.",
        sight: { shot: "mac-company", alt: "A company with its projects, deals and invoices" },
        isWide: true,
      },
      {
        title: "A proposal that adds itself up",
        text: "Change a quantity, and the total follows. The PDF is ready, and every version you sent stays as it was.",
        sight: { piece: "proposal", label: "Line items of a proposal", height: "h-[27rem]" },
        isWide: true,
      },
    ],
    also: [
      "Who decides, who helps and who objects",
      "What customers said, linked to the ideas it led to",
      "When you last met somebody, without entering it",
      "Projects that remember the deal they came from",
    ],
    docs: "using/contacts/",
  },
  {
    slug: "finance",
    name: "Finance",
    label: "Invoices and outlook",
    tone: "emerald",
    title: "Know whether the money is enough",
    description:
      "Invoices, income and expenses, with an honest look ahead: what has arrived, what is fixed and what is only possible.",
    shot: "mac-finances",
    shotAlt: "Income next to expenses, and how both develop over the year",
    parts: [
      {
        title: "One bar, one answer",
        text: "Full is received, half is fixed, striped is possible. Open deals count with their chance.",
        sight: { piece: "coverage", label: "Income next to expenses", height: "min-h-[22rem]" },
      },
      {
        title: "Month by month",
        text: "What comes again counts by itself, until the day it ends.",
        sight: {
          piece: "months",
          label: "Income and expenses of each month",
          height: "min-h-[22rem]",
        },
      },
      {
        title: "Invoices the law likes",
        text: "Numbers without gaps, a PDF that also contains the electronic invoice (EN 16931), and nothing that changes after it was sent.",
        sight: { shot: "mac-invoice", alt: "An invoice that was sent" },
        isWide: true,
      },
      {
        title: "Mark it as paid",
        text: "Or add a statement of your bank, and your agent proposes what belongs together.",
        sight: { piece: "income", label: "Income that is outstanding", height: "h-[24rem]" },
        isWide: true,
      },
    ],
    also: [
      "From the proposal to the invoice with one click",
      "Payments in parts, and invoices to take one back",
      "Without VAT, and nothing counted twice",
      "Expenses that are only a forecast",
    ],
    docs: "using/money/",
  },
  {
    slug: "agents",
    name: "Agents",
    label: "Claude, ChatGPT and others as colleagues",
    tone: "rose",
    title: "Agents with a seat at the table",
    description:
      "Claude, ChatGPT, Gemini, Mistral or an agent of your own take part under their own name. You see what they look at, and every change is in the history.",
    shot: "mac-project",
    shotAlt: "A project in which people and Claude have tasks",
    parts: [
      {
        title: "Just write @claude",
        text: "In a comment, on a record or on a paragraph. It answers there, with your rights and on your own account. If you use ChatGPT, Gemini or Mistral, call that one, by any name you like. Here the answer is prepared, in the app it is real.",
        sight: { piece: "comments", label: "Comments on a task", height: "h-[26rem]" },
      },
      {
        title: "Or give it a task",
        text: "It gets to work, and hands it back when it is done. Nobody else can call your agent.",
        sight: { phone: "iphone-tasks", alt: "Tasks of people and Claude on an iPhone" },
      },
      {
        title: "Let it do the same thing every time",
        text: "Write down once how you prepare a meeting or record a bill. Your agent does it with a click, at a fixed time, or whenever something is new or has moved on: a file you drop in, a proposal that is accepted, a meeting that is over. If you want, it first gives you a task with what it would do, and goes on once you have ticked that off.",
        sight: { piece: "automation", label: "An automation with a question", height: "h-[34rem]" },
        isWide: true,
      },
      {
        title: "Any other agent, through MCP",
        text: "Connect any agent that speaks MCP to everything in unite: tasks, texts, transcripts, customers and money. It never acts because another agent told it to.",
        sight: { shot: "mac-goal", alt: "A goal with the projects that lead to it" },
        isWide: true,
      },
    ],
    also: [
      "Claude, ChatGPT, Gemini or Mistral, one for each person",
      "Any name you like, such as @chatty",
      "Its own face, always in orange",
      "Everything it does can be taken back",
      "Brings your data over from other tools",
      "You allow it in the browser, and end it there",
    ],
    docs: "agents/claude/",
  },
  {
    slug: "automations",
    name: "Automations",
    label: "Written once, done every time",
    tone: "rose",
    title: "Write it down once. Your agent does it every time.",
    description:
      "Tell your agent in your own words what to do, and when. It starts by itself, and asks you before anything you want to decide.",
    shot: "mac-automations",
    shotAlt: "A list of automations with what starts them and when they last ran",
    parts: [
      {
        title: "Try it here",
        text: "Press Start. The answer is prepared, in the app it is real.",
        sight: {
          piece: "automation",
          label: "An automation that waits for an answer",
          height: "h-[42rem] sm:h-[37rem]",
        },
        isWide: true,
      },
      {
        title: "Before and after a meeting",
        text: "The agenda is there an hour before, and the result right after.",
        sight: {
          shot: "mac-preparation",
          alt: "The preparation of a meeting, written by an automation",
        },
      },
      {
        title: "It asks when it is not sure",
        text: "What it would do becomes a task. Take away what you do not want, and it goes on.",
        sight: {
          shot: "mac-question",
          alt: "A task in which Claude asks which invoices to record",
        },
      },
    ],
    also: [
      "Manual: a button below the title of every record it is for",
      "Schedule: every Monday at eight, look for new bills",
      "Record created or status changed: drop in a file, and it is put where it belongs",
      "One automation can lead to the next, never in circles",
      "One click stops a run",
    ],
    docs: "using/automations/",
  },
  {
    slug: "offline",
    name: "Offline",
    label: "Always there",
    tone: "emerald",
    title: "Works on a train, in a tunnel, in the woods",
    description:
      "Every device has a full copy. Read and change everything without a connection, and nothing gets lost when you are back.",
    shot: "mac-days",
    shotAlt: "Tasks by date, from the copy on the device",
    parts: [
      {
        title: "Try it: cut the connection",
        text: "Two devices, each with a copy. Switch the phone off the net, change things on both, and switch it on again.",
        sight: {
          piece: "offline",
          label: "Two devices with a switch for the connection",
          height: "min-h-[30rem]",
        },
        isWide: true,
      },
      {
        title: "Nobody waits for a server",
        text: "Whatever you do happens on your device first. That is why nothing in unite has a spinner after a click.",
        sight: { shot: "mac-messages", alt: "Messages in a group" },
      },
      {
        title: "Two people, one paragraph",
        text: "Texts merge letter by letter, records field by field. Whatever loses against a later change is still in the history.",
        sight: { phone: "iphone-meeting", alt: "The result of a meeting on an iPhone" },
      },
    ],
    also: [
      "Meetings are recorded offline, too",
      "What waits to be sent survives a restart",
      "Changes that cannot be kept are shown, never dropped",
      "Signing out removes the copy",
    ],
    docs: "using/offline/",
  },
  {
    slug: "apps",
    name: "Native apps",
    label: "iPhone, iPad and Mac",
    tone: "violet",
    title: "At home on every Apple device",
    description:
      "Apps for iPhone, iPad and Mac with what only an app can do: the Dynamic Island, widgets, shortcuts, notifications and recording.",
    shot: "mac-today",
    shotAlt: "Today in the app for the Mac",
    parts: [
      {
        title: "On the iPhone",
        text: "The tabs of the system, a finger that swipes a task away, and a recording in the Dynamic Island.",
        sight: {
          phone: "iphone-content",
          alt: "The tabs of an iPhone, made of glass, above the list of everything in unite",
          isLower: true,
        },
      },
      {
        title: "On the lock screen",
        text: "Pause and end a recording without unlocking.",
        sight: { native: "lock" },
      },
      {
        title: "On the Mac",
        text: "Menus and shortcuts for everything you do often, a recording around the camera, and dictation in every app.",
        sight: { native: "dictation" },
      },
      {
        title: "On the home screen",
        text: "A widget that starts a recording with one press. The control center and the action button do the same.",
        sight: { native: "widget" },
      },
      {
        title: "On the iPad",
        text: "The whole workspace, for fingers or a keyboard.",
        sight: { shot: "ipad-opportunities", alt: "Deals on an iPad" },
        isWide: true,
      },
    ],
    also: [
      "Several accounts and servers side by side",
      "Notifications with buttons",
      "Shortcuts and Siri",
      "Light and dark, and large text",
      "In English and German",
    ],
    docs: "using/apps/",
  },
];
