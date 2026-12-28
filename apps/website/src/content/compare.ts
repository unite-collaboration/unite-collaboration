/**
 * What unite and other tools can do. Everything about the others was read in their own documentation on the day below, and
 * the pages say where. What we did not find there is said to be not found, never to be missing.
 */
export const CHECKED = "2026-12-28";

export type Level = "yes" | "partly" | "no" | "unknown";
export type Fact = readonly [Level, string];

export const criteria = {
  tasks: "Tasks and projects",
  docs: "Documents, written together",
  crm: "Customers and pipeline",
  money: "Proposals and invoices",
  meetings: "Meetings turned into text",
  chat: "Messages between people",
  agents: "Agents that take part",
  mcp: "MCP server for any agent",
  offline: "Works offline",
  apps: "Apps",
  fields: "Your own fields",
  open: "Open source",
  host: "On your own server",
  price: "Price",
} as const;
export type Criterion = keyof typeof criteria;
export type Facts = Record<Criterion, Fact>;

const notFound: Fact = ["unknown", "Not found"];

export const unite: Facts = {
  tasks: ["yes", "Boards, dates, subtasks, projects and goals"],
  docs: ["yes", "At the same time, with a history"],
  crm: ["yes", "Companies, contacts, deals and feedback"],
  money: ["yes", "Both as PDF, with electronic invoices"],
  meetings: ["yes", "On your device, with names. Apple devices only"],
  chat: ["yes", "With one person or a group"],
  agents: ["yes", "Members with a name, tasks and a history"],
  mcp: ["yes", "Built in"],
  offline: ["yes", "All records and texts, on every device"],
  apps: ["partly", "iPhone, iPad and Mac, which you build yourself for now. A browser elsewhere"],
  fields: ["no", "Fixed on purpose"],
  open: ["yes", "MIT, all of it"],
  host: ["yes", "The only way so far: nobody hosts it for you"],
  price: ["yes", "Free. You pay for your server"],
};

export interface Tool {
  slug: string;
  name: string;
  /** What it is, in the words people search for. */
  kind: string;
  /** One sentence: what makes the two different. */
  difference: string;
  intro: string;
  /** When unite is the better choice. */
  forUnite: string[];
  /** When the other one is. */
  forThem: string[];
  facts: Facts;
  sources: readonly (readonly [title: string, href: string])[];
}

export const tools: Tool[] = [
  {
    slug: "notion",
    name: "Notion",
    kind: "workspace for documents and databases",
    difference: "Notion is a box of bricks. unite is a house that is already built.",
    intro:
      "Notion gives you pages and databases, and you build your own tasks, CRM and wiki out of them. In unite, tasks, customers, meetings and money are there from the first minute, and know about each other.",
    forUnite: [
      "You want a CRM, proposals and invoices without building them",
      "Everything should be there without a connection, not only pages you chose before",
      "Meetings should be understood on your device, without an upload",
      "Your data should be on your own server, in the EU or anywhere else",
    ],
    forThem: [
      "You want to build your own databases, fields and views",
      "You need templates, integrations and a large community",
      "You want somebody else to host it, with support",
      "You work on Windows or Android and want an app there",
    ],
    facts: {
      tasks: ["yes", "Built from databases, with boards and other views"],
      docs: ["yes", "A mature editor and wiki"],
      crm: ["partly", "To build yourself, or from a template"],
      money: notFound,
      meetings: ["yes", "Without a bot. Sound from a phone is uploaded, then deleted"],
      chat: notFound,
      agents: ["yes", "Custom agents, paid with credits"],
      mcp: ["yes", "Official"],
      offline: ["partly", "Pages you mark, and 50 rows of a database"],
      apps: ["yes", "Mac, Windows, iPhone, iPad and Android"],
      fields: ["yes", "As many as you like"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of Notion"],
      price: ["partly", "Free to begin. Plus $10, Business $20"],
    },
    sources: [
      ["Prices", "https://www.notion.com/pricing"],
      ["AI meeting notes", "https://www.notion.com/help/ai-meeting-notes"],
      [
        "Working offline",
        "https://www.notion.com/help/guides/working-offline-in-notion-everything-you-need-to-know",
      ],
      ["Agents", "https://www.notion.com/product/agents"],
      ["MCP", "https://developers.notion.com/docs/mcp"],
      ["Data residency", "https://www.notion.com/help/data-residency"],
    ],
  },
  {
    slug: "linear",
    name: "Linear",
    kind: "issue tracker for product teams",
    difference: "Linear is the best place for issues. unite is a place for the whole company.",
    intro:
      "Linear plans and builds software, fast and with the keyboard. unite shares that love for speed, and adds what happens around the product: customers, meetings, offers and invoices.",
    forUnite: [
      "Sales, meetings and finance should be in the same place as the work",
      "You want to work offline for hours, not only for a moment",
      "You want an open source tool on your own server",
      "Your team does more than software",
    ],
    forThem: [
      "You build software and need cycles, triage and insights",
      "Your work is tied to GitHub, Slack and support tools",
      "You want coding agents that work on issues in depth",
      "You want a hosted product with years of polish",
    ],
    facts: {
      tasks: ["yes", "Issues, projects and initiatives"],
      docs: ["yes", "Written together, with versions"],
      crm: ["partly", "Requests of customers, linked to issues"],
      money: notFound,
      meetings: notFound,
      chat: notFound,
      agents: ["yes", "Issues can be delegated to them"],
      mcp: ["yes", "Official"],
      offline: ["partly", "“A failsafe and not a full-fledged feature”, says Linear"],
      apps: ["yes", "Mac, Windows, iPhone, iPad and Android"],
      fields: notFound,
      open: ["no", "No"],
      host: ["no", "Only in the cloud of Linear"],
      price: ["partly", "Free up to 250 issues. Basic $10, Business $16"],
    },
    sources: [
      ["Prices", "https://linear.app/pricing"],
      ["Apps and offline", "https://linear.app/docs/get-the-app"],
      ["Mobile apps", "https://linear.app/mobile"],
      ["Documents", "https://linear.app/docs/project-documents"],
      ["Customer requests", "https://linear.app/docs/customer-requests"],
      ["MCP", "https://linear.app/docs/mcp"],
    ],
  },
  {
    slug: "twenty",
    name: "Twenty",
    kind: "open source CRM",
    difference: "Twenty is an open source CRM. unite has a CRM, and the work that follows from it.",
    intro:
      "Both are open source, and both run on your server. Twenty goes deep into customers, with objects and workflows of your own. unite connects the customer to the meeting, the project, the proposal and the invoice.",
    forUnite: [
      "After the deal is won, the work should go on in the same tool",
      "You write proposals and invoices, and want to know if the money is enough",
      "You want to work offline and with native apps",
      "You prefer the MIT license",
    ],
    forThem: [
      "You need your own objects, fields and workflows",
      "Sales is your whole job, with email sequences and dashboards",
      "You need roles and permissions for single records",
      "You want an open source CRM that somebody hosts for you",
    ],
    facts: {
      tasks: ["yes", "Tasks and notes next to customers"],
      docs: ["partly", "Notes. A wiki was not found"],
      crm: ["yes", "Its strength, with your own objects"],
      money: ["partly", "Through workflows and other tools"],
      meetings: ["partly", "With an app that sends a bot into the call"],
      chat: notFound,
      agents: ["yes", "In workflows and in a chat, paid with credits"],
      mcp: ["yes", "Official"],
      offline: notFound,
      apps: ["partly", "In the browser. Others were not found"],
      fields: ["yes", "Objects and fields without a limit"],
      open: ["yes", "AGPL, some parts need a license"],
      host: ["yes", "With Docker"],
      price: ["partly", "Free on your server. Cloud from $9"],
    },
    sources: [
      ["Prices", "https://twenty.com/pricing"],
      ["License", "https://github.com/twentyhq/twenty/blob/main/LICENSE"],
      ["Key features", "https://docs.twenty.com/getting-started/key-features"],
      [
        "Quotes and invoices",
        "https://docs.twenty.com/user-guide/workflows/how-tos/connect-to-other-tools/generate-quote-or-invoice-from-twenty",
      ],
      ["MCP", "https://docs.twenty.com/user-guide/ai/capabilities/mcp"],
    ],
  },
  {
    slug: "granola",
    name: "Granola",
    kind: "AI notepad for meetings",
    difference: "Granola writes down the meeting. unite also has what comes before and after it.",
    intro:
      "Neither of them sends a bot into your call. Granola turns your notes into a polished summary in the cloud. unite understands the meeting on your own device, and links what was said to tasks, customers and projects.",
    forUnite: [
      "The sound of your meetings should never leave your device",
      "Tasks from a meeting should lead back to the second they were said",
      "Voices should be recognised by name, also in a room",
      "Notes, customers and projects should be in one place",
    ],
    forThem: [
      "You want a finished summary without doing anything",
      "You work on Windows or Android",
      "You want an app that is ready to install today",
      "Your team stays with other tools, and only needs notes in them",
    ],
    facts: {
      tasks: ["unknown", "Not found, except next steps in notes"],
      docs: ["partly", "Notes of meetings, in folders"],
      crm: ["partly", "A list of people and companies you met"],
      money: notFound,
      meetings: ["yes", "Without a bot. Understood in the cloud"],
      chat: notFound,
      agents: notFound,
      mcp: ["yes", "Official"],
      offline: notFound,
      apps: ["yes", "Mac, Windows, iPhone, iPad, Android and Apple Watch"],
      fields: notFound,
      open: ["no", "No"],
      host: ["no", "Only in the cloud, in the US"],
      price: ["partly", "Free with 30 days of history. Business $14"],
    },
    sources: [
      ["Prices", "https://www.granola.ai/pricing"],
      ["Transcription", "https://docs.granola.ai/help-center/taking-notes/transcription"],
      ["People and companies", "https://docs.granola.ai/help-center/people-and-companies"],
      [
        "Security and privacy",
        "https://docs.granola.ai/help-center/consent-security-privacy/security-privacy-data-faqs",
      ],
      ["MCP", "https://docs.granola.ai/help-center/sharing/integrations/mcp"],
    ],
  },
  {
    slug: "clickup",
    name: "ClickUp",
    kind: "all-in-one work platform",
    difference:
      "Both want to be one app for everything. ClickUp has more of it, unite has less to set up.",
    intro:
      "ClickUp offers nearly every feature, view and setting there is. unite decides more for you: the same fields for everybody, one way to do things, and customers and money as real parts of it.",
    forUnite: [
      "You want fewer settings and less to learn",
      "You write proposals and invoices",
      "You want to change everything offline, not only add tasks",
      "You want it on your own server, as open source",
    ],
    forThem: [
      "You want to shape views, fields and automations yourself",
      "You need an app for Windows, Linux or Android",
      "You have many teams that all work differently",
      "You want hosting, support and certificates",
    ],
    facts: {
      tasks: ["yes", "Many views, very flexible"],
      docs: ["yes", "Written together"],
      crm: ["partly", "Set up from tasks and templates"],
      money: notFound,
      meetings: ["yes", "A bot joins the call"],
      chat: ["yes", "Built in"],
      agents: ["yes", "Super Agents, with tasks of their own"],
      mcp: ["yes", "Official"],
      offline: ["partly", "New tasks, and what was opened before"],
      apps: ["yes", "Mac, Windows, Linux, iPhone and Android"],
      fields: ["yes", "Many kinds"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of ClickUp"],
      price: ["partly", "Free to begin. Core $9, Business $17"],
    },
    sources: [
      ["Prices", "https://clickup.com/pricing"],
      ["Offline mode", "https://help.clickup.com/hc/en-us/articles/6308895791127-Offline-Mode"],
      [
        "Super Agents",
        "https://help.clickup.com/hc/en-us/articles/36487554975255-Get-started-with-Super-Agents",
      ],
      ["MCP", "https://help.clickup.com/hc/en-us/articles/33335772678423-What-is-ClickUp-MCP"],
      ["CRM", "https://clickup.com/teams/crm"],
    ],
  },
  {
    slug: "asana",
    name: "Asana",
    kind: "work management for teams",
    difference: "Asana coordinates large teams. unite runs a small company.",
    intro:
      "Asana is made for many people who work on goals across departments. unite is made for teams where the same people talk to customers, do the work and write the invoice.",
    forUnite: [
      "Customers, proposals and invoices belong to your work",
      "You want everything offline, also on your computer",
      "Your notes from meetings should stay on your device while they are made",
      "You want to own the software and the data",
    ],
    forThem: [
      "You coordinate many teams, with rules and portfolios",
      "You need roles, SAML and an admin console",
      "You want an app for Windows or Android",
      "You want a vendor with support",
    ],
    facts: {
      tasks: ["yes", "Its strength, with goals"],
      docs: ["partly", "Pages with comments and versions"],
      crm: ["partly", "A template with your own fields"],
      money: notFound,
      meetings: ["yes", "Without a bot, on Advanced and up"],
      chat: ["partly", "Messages as posts, not a chat"],
      agents: ["yes", "AI Teammates"],
      mcp: ["yes", "Official"],
      offline: ["partly", "On phones"],
      apps: ["yes", "Mac, Windows, iPhone and Android"],
      fields: ["yes", "On paid plans"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of Asana"],
      price: ["partly", "Free for 2 people. Starter $10.99, Advanced $24.99"],
    },
    sources: [
      ["Prices", "https://asana.com/pricing"],
      ["Meetings", "https://help.asana.com/s/article/asana-meetings?language=en_US"],
      ["Offline on iOS", "https://help.asana.com/s/article/asana-for-ios?language=en_US"],
      ["Messages", "https://help.asana.com/s/article/messages?language=en_US"],
      ["MCP", "https://developers.asana.com/docs/using-asanas-mcp-server"],
    ],
  },
  {
    slug: "monday",
    name: "monday.com",
    kind: "work platform and CRM",
    difference: "monday.com sells work and CRM as separate products. In unite they are one.",
    intro:
      "monday.com is built from boards that you shape for each process, with products for work, sales and service. unite has one model for all of it, so that a customer, a project and an invoice are never copied.",
    forUnite: [
      "You do not want to pay for work and CRM separately",
      "You are fewer than three people, or do not want to count seats",
      "You need texts and transcripts next to the numbers",
      "You want open source on your own server",
    ],
    forThem: [
      "You want to automate your own processes without code",
      "You need dashboards over many boards",
      "You want many templates and integrations",
      "You want an app for Windows or Android",
    ],
    facts: {
      tasks: ["yes", "Boards you shape yourself"],
      docs: ["yes", "Workdocs, written together"],
      crm: ["yes", "As a product of its own, from $12"],
      money: ["yes", "Quotes and invoices, in the CRM"],
      meetings: ["yes", "With a bot, or recorded in the desktop app"],
      chat: ["partly", "Their help pages differ about it"],
      agents: ["yes", "They start when an item is given to them"],
      mcp: ["yes", "Official"],
      offline: ["partly", "On phones, most actions on boards"],
      apps: ["yes", "Mac, Windows, iPhone and Android"],
      fields: ["yes", "Columns of many kinds"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of monday.com"],
      price: ["partly", "Free for 2 people. From $9, at least 3 seats"],
    },
    sources: [
      ["Prices", "https://monday.com/pricing"],
      ["Prices of the CRM", "https://monday.com/crm/pricing"],
      [
        "Quotes and invoices",
        "https://support.monday.com/hc/en-us/articles/21050405375762-The-new-Quotes-Invoices",
      ],
      [
        "AI Notetaker",
        "https://support.monday.com/hc/en-us/articles/28017248522130-monday-com-AI-Notetaker",
      ],
      [
        "Offline mode",
        "https://support.monday.com/hc/en-us/articles/360017712819-Mobile-app-Offline-Mode",
      ],
    ],
  },
  {
    slug: "hubspot",
    name: "HubSpot",
    kind: "CRM and marketing platform",
    difference: "HubSpot finds customers. unite looks after them, and does the work.",
    intro:
      "HubSpot is a platform for marketing, sales and service around a CRM. unite has a smaller CRM, and everything a team needs once somebody has said yes.",
    forUnite: [
      "You know your customers, and need no marketing machine",
      "Projects, documents and messages should be next to the deal",
      "You want proposals and invoices without a higher plan",
      "You do not want a price that grows with each step",
    ],
    forThem: [
      "You need newsletters, landing pages and forms",
      "You have a sales team that calls and writes in sequences",
      "You run a help desk",
      "You need reports for management and many integrations",
    ],
    facts: {
      tasks: ["yes", "Tasks, and projects with a board"],
      docs: notFound,
      crm: ["yes", "Its strength"],
      money: ["yes", "Invoices for everybody, quotes on higher plans"],
      meetings: ["yes", "A bot joins the call"],
      chat: notFound,
      agents: ["yes", "Breeze agents"],
      mcp: ["yes", "Official"],
      offline: ["partly", "On phones, the last 200 records"],
      apps: ["partly", "iPhone and Android. A browser on computers"],
      fields: ["yes", "10 on the free plan, more on others"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of HubSpot"],
      price: ["partly", "Free for 2 people. Starter $20 as list price"],
    },
    sources: [
      ["Prices", "https://www.hubspot.com/pricing/crm"],
      ["Invoices", "https://www.hubspot.com/products/revenue/invoices"],
      ["Quotes", "https://knowledge.hubspot.com/quotes/set-up-quotes"],
      [
        "Notetaker",
        "https://knowledge.hubspot.com/meetings-tool/record-and-take-notes-in-meetings-with-meeting-notetaker",
      ],
      [
        "Offline",
        "https://knowledge.hubspot.com/records/access-records-offline-in-the-hubspot-mobile-app",
      ],
    ],
  },
  {
    slug: "attio",
    name: "Attio",
    kind: "flexible CRM",
    difference: "Attio is a CRM you shape. unite is a workspace that has one.",
    intro:
      "Attio is a beautiful and flexible CRM for sales teams. unite keeps the CRM simple, and puts tasks, documents, meetings, proposals and invoices around it.",
    forUnite: [
      "Your team does the work as well as the selling",
      "You write proposals and invoices",
      "Calls should be understood on your device, without a bot",
      "You want to work offline, or on your own server",
    ],
    forThem: [
      "You need your own objects and a flexible data model",
      "You want email sequences, reports and SQL",
      "You want your inbox to fill the CRM by itself",
      "You want a hosted product with an app store",
    ],
    facts: {
      tasks: ["partly", "Tasks. Projects were not found"],
      docs: ["partly", "Notes, written together"],
      crm: ["yes", "Its strength, with your own objects"],
      money: ["partly", "Through partners"],
      meetings: ["yes", "A bot joins the call, on Pro and up"],
      chat: notFound,
      agents: ["yes", "In workflows, paid with credits"],
      mcp: ["yes", "Official"],
      offline: ["no", "Not on the desktop, says Attio"],
      apps: ["yes", "Mac, iPhone and Android"],
      fields: ["yes", "Also your own objects"],
      open: ["no", "No"],
      host: ["no", "Only in the cloud of Attio"],
      price: ["partly", "Free for 3 people. Plus from $40, each more $35"],
    },
    sources: [
      ["Prices", "https://attio.com/pricing"],
      [
        "Desktop app and offline",
        "https://attio.com/help/reference/tools-and-extensions/attio-on-desktop",
      ],
      [
        "Recording calls",
        "https://attio.com/help/reference/productivity-collaborating/call-intelligence/recording-calls-with-attio",
      ],
      ["MCP", "https://docs.attio.com/mcp/overview"],
    ],
  },
  {
    slug: "odoo",
    name: "Odoo",
    kind: "open core business suite",
    difference: "Odoo runs a whole business. unite runs the day of a team.",
    intro:
      "Odoo has an app for everything from accounting to manufacturing. unite is much smaller: it stops before the accounting, and is quicker to learn, with documents and meetings at its heart.",
    forUnite: [
      "You want something people like to open every day",
      "You need documents, meetings and messages more than a warehouse",
      "You want native apps and a workspace that is complete offline",
      "You want all of it to be open source, not a part",
    ],
    forThem: [
      "You need accounting, stock, manufacturing or payroll",
      "You run a shop or a till",
      "You want a partner who sets it up",
      "You need modules for your country and your industry",
    ],
    facts: {
      tasks: ["yes", "In the free edition"],
      docs: ["partly", "Knowledge, in the paid edition"],
      crm: ["yes", "In the free edition"],
      money: ["yes", "Its strength, with electronic invoices"],
      meetings: ["partly", "Voice to text in the browser, without a bot"],
      chat: ["yes", "Discuss"],
      agents: ["yes", "On the Custom plan"],
      mcp: ["unknown", "Not found in their documentation"],
      offline: ["partly", "What was opened before"],
      apps: ["partly", "iPhone and Android, in the paid edition"],
      fields: ["partly", "With Studio, in the paid edition"],
      open: ["partly", "Community is LGPL, Enterprise is not open"],
      host: ["yes", "Community, or the Custom plan"],
      price: ["partly", "One app is free. Differs by country"],
    },
    sources: [
      ["Prices", "https://www.odoo.com/pricing"],
      ["Community and Enterprise", "https://www.odoo.com/page/editions"],
      ["Licenses", "https://www.odoo.com/documentation/19.0/legal/licenses.html"],
      [
        "Offline mode",
        "https://www.odoo.com/documentation/19.0/applications/general/offline_mode.html",
      ],
      [
        "Voice transcription",
        "https://www.odoo.com/documentation/19.0/applications/productivity/ai/voice.html",
      ],
    ],
  },
  {
    slug: "plane",
    name: "Plane",
    kind: "open source project management",
    difference: "Plane is an open source home for issues. unite is one for the whole team.",
    intro:
      "Both can run on your own server. Plane tracks work for product teams, with cycles and modules. unite adds customers, meetings and money, and keeps the planning simpler.",
    forUnite: [
      "Customers and finance belong to your work",
      "You want native apps with your own free server",
      "You want to edit offline",
      "You want one edition with everything in it",
    ],
    forThem: [
      "You replace Jira, with cycles, modules and time tracking",
      "You need SAML, LDAP or a server without internet",
      "You want a cloud version, free for 12 people",
      "You want an app for Linux or Android",
    ],
    facts: {
      tasks: ["yes", "Its strength, with cycles and modules"],
      docs: ["yes", "Pages. The wiki is on paid plans"],
      crm: ["partly", "Customers of work items, on Business"],
      money: notFound,
      meetings: notFound,
      chat: notFound,
      agents: ["yes", "They can be assigned, on paid plans"],
      mcp: ["yes", "Official"],
      offline: ["partly", "On phones, to read what was opened"],
      apps: ["yes", "Mac, Linux, iPhone, iPad and Android"],
      fields: ["partly", "With types of work items, on paid plans"],
      open: ["partly", "Community is AGPL, paid features are not in it"],
      host: ["yes", "The apps for phones need the paid edition"],
      price: ["partly", "Free for 12 people. Pro $6, Business $13"],
    },
    sources: [
      ["Prices", "https://plane.so/pricing"],
      ["Editions", "https://developers.plane.so/self-hosting/editions-and-versions"],
      ["Mobile apps and offline", "https://docs.plane.so/devices/mobile"],
      ["Agents", "https://plane.so/blog/agents-are-now-live-in-plane"],
      ["License", "https://github.com/makeplane/plane/blob/HEAD/LICENSE.txt"],
    ],
  },
  {
    slug: "affine",
    name: "AFFiNE",
    kind: "local-first documents and whiteboards",
    difference: "AFFiNE is for thinking on a canvas. unite is for getting things done together.",
    intro:
      "Both keep a copy on your device and work without a connection. AFFiNE merges documents with an endless whiteboard. unite has no whiteboard, and instead tasks, customers, meetings and money.",
    forUnite: [
      "You need real tasks, projects and a CRM",
      "Meetings should be understood on your device, with names",
      "Agents should be members who can also write",
      "You want proposals and invoices",
    ],
    forThem: [
      "You think in sketches and need a whiteboard",
      "You mostly write for yourself, without an account",
      "You want an app on Windows, Linux and Android",
      "You want databases with your own fields",
    ],
    facts: {
      tasks: ["partly", "Boards out of databases"],
      docs: ["yes", "With a whiteboard, written together"],
      crm: notFound,
      money: notFound,
      meetings: ["partly", "On a Mac, without a bot. Not on your own server"],
      chat: notFound,
      agents: notFound,
      mcp: ["yes", "To read. Writing is being tested"],
      offline: ["yes", "On the desktop"],
      apps: ["yes", "Mac, Windows, Linux, iPhone and Android"],
      fields: ["yes", "In databases"],
      open: ["partly", "Mostly MIT, the server has a license of its own"],
      host: ["yes", "Free for up to 10 people"],
      price: ["partly", "Free to begin. Pro $6.75, Team $10"],
    },
    sources: [
      ["Prices", "https://affine.pro/pricing"],
      ["License", "https://github.com/toeverything/AFFiNE/blob/HEAD/LICENSE"],
      ["Hosting it yourself", "https://docs.affine.pro/self-host-affine/features/basic-user-quota"],
      ["Meetings on a Mac", "https://docs.affine.pro/features/meeting-macos"],
      ["MCP", "https://affine.pro/mcp"],
    ],
  },
];

/** What people come from most often, for the table on the first page. */
export const mainTools = ["notion", "linear", "twenty", "granola"].flatMap(
  (slug) => tools.find((tool) => tool.slug === slug) ?? [],
);
