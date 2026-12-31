import type { EntityType } from "@unite/contracts";
import {
  AudioLinesIcon,
  BanknoteArrowDownIcon,
  BanknoteArrowUpIcon,
  BookmarkIcon,
  BuildingIcon,
  CalendarIcon,
  ChartColumnIcon,
  CircleCheckIcon,
  ContactIcon,
  FileSignatureIcon,
  FileTextIcon,
  FolderIcon,
  GoalIcon,
  HouseIcon,
  InboxIcon,
  LayoutGridIcon,
  LayoutTemplateIcon,
  LightbulbIcon,
  type LucideIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  MessageSquareQuoteIcon,
  PaletteIcon,
  PaperclipIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShapesIcon,
  TagIcon,
  TargetIcon,
  Trash2Icon,
  UserRoundIcon,
  ZapIcon,
} from "lucide-react";
import { t } from "./i18n";

export interface Place {
  title: string;
  icon: LucideIcon;
}

/**
 * Every place in the app, by the first part of its address. The sidebar, the breadcrumbs and the command
 * menu all read it from here, so that a place is called the same everywhere.
 */
export const places = {
  today: { title: t("Today"), icon: HouseIcon },
  inbox: { title: t("Inbox"), icon: InboxIcon },
  messages: { title: t("Messages"), icon: MessageCircleIcon },
  tasks: { title: t("Tasks"), icon: CircleCheckIcon },
  projects: { title: t("Projects"), icon: FolderIcon },
  goals: { title: t("Goals"), icon: GoalIcon },
  meetings: { title: t("Meetings"), icon: CalendarIcon },
  automations: { title: t("Automations"), icon: ZapIcon },
  documents: { title: t("Documents"), icon: FileTextIcon },
  files: { title: t("Files"), icon: PaperclipIcon },
  assets: { title: t("Assets"), icon: ShapesIcon },
  /** Shown on the page of the assets, not in the sidebar. */
  templates: { title: t("Templates"), icon: LayoutTemplateIcon },
  designs: { title: t("Design systems"), icon: PaletteIcon },
  companies: { title: t("Companies"), icon: BuildingIcon },
  contacts: { title: t("Contacts"), icon: ContactIcon },
  opportunities: { title: t("Opportunities"), icon: TargetIcon },
  proposals: { title: t("Proposals"), icon: FileSignatureIcon },
  ideas: { title: t("Ideas"), icon: LightbulbIcon },
  feedback: { title: t("Feedback"), icon: MessageSquareQuoteIcon },
  finances: { title: t("Overview"), icon: ChartColumnIcon },
  income: { title: t("Income"), icon: BanknoteArrowDownIcon },
  /** Shown on the page of the income, not in the sidebar. */
  invoices: { title: t("Invoices"), icon: ReceiptTextIcon },
  expenses: { title: t("Expenses"), icon: BanknoteArrowUpIcon },
  trash: { title: t("Trash"), icon: Trash2Icon },
  settings: { title: t("Settings"), icon: SettingsIcon },
  /** The other two are only on a phone: what is about oneself, and everything that has no tab. */
  profile: { title: t("Profile"), icon: UserRoundIcon },
  content: { title: t("Content"), icon: LayoutGridIcon },
} as const satisfies Record<string, Place>;

export type PlaceName = keyof typeof places;

/** What is about this person, apart from the content: icons in one row at the top of the sidebar. */
export const personal: PlaceName[] = ["today", "inbox", "messages"];

/** The content, in the sidebar with its names. */
export const navigation: { label: string; places: PlaceName[] }[] = [
  { label: t("Work"), places: ["tasks", "projects", "goals", "meetings", "automations"] },
  { label: t("Knowledge"), places: ["documents", "assets", "files", "ideas", "feedback"] },
  { label: t("Customers"), places: ["companies", "contacts", "opportunities", "proposals"] },
  { label: t("Finance"), places: ["finances", "income", "expenses"] },
];

const within: Record<string, PlaceName> = {
  invoices: "income",
  templates: "assets",
  designs: "assets",
};

/** The place in the sidebar that a page belongs to. */
export function placeOf(section: string): PlaceName | undefined {
  const name = within[section] ?? section;
  return name in places ? (name as PlaceName) : undefined;
}

/** Seldom needed: in the menu of whoever is signed in, or after everything else where there is no room. */
export const secondary: PlaceName[] = ["settings", "trash"];

/**
 * On a phone, at the bottom instead of the sidebar. The search is next to them.
 * `symbol` is what an app for iOS shows that has no picture for a tab, by its name in SF Symbols.
 */
export const tabs: { place: PlaceName; symbol: string }[] = [
  { place: "profile", symbol: "person.crop.circle.fill" },
  { place: "today", symbol: "house.fill" },
  { place: "messages", symbol: "bubble.left.and.bubble.right.fill" },
  { place: "content", symbol: "square.grid.2x2.fill" },
];
export const isTab = (section = "today") => tabs.some(({ place }) => place === section);

export const onlyOnPhones: PlaceName[] = ["profile", "content"];

/** On a phone, these are on the page about oneself, as they are in the menu of the person elsewhere. */
const aboutOneself = new Set<string>(["inbox", ...secondary]);

/** What is behind the last tab. */
export const restOfTabs = navigation;

/** Which tab a page belongs to. */
export const tabOf = (section = "today"): PlaceName => {
  if (aboutOneself.has(section)) return "profile";
  return isTab(section) ? (section as PlaceName) : "content";
};

/** Only a conversation has the whole screen: people write at the bottom of it. */
export const hasTabs = (section: string | undefined, id: string | undefined) =>
  !id || section !== "messages";

export const typeIcons: Partial<Record<EntityType, LucideIcon>> = {
  task: CircleCheckIcon,
  project: FolderIcon,
  goal: GoalIcon,
  idea: LightbulbIcon,
  feedback: MessageSquareQuoteIcon,
  transcript: AudioLinesIcon,
  meeting: CalendarIcon,
  automation: ZapIcon,
  document: FileTextIcon,
  file: PaperclipIcon,
  asset: ShapesIcon,
  template: LayoutTemplateIcon,
  design_system: PaletteIcon,
  company: BuildingIcon,
  contact: ContactIcon,
  opportunity: TargetIcon,
  proposal: FileSignatureIcon,
  invoice: ReceiptTextIcon,
  category: TagIcon,
  income: BanknoteArrowDownIcon,
  expense: BanknoteArrowUpIcon,
  view: BookmarkIcon,
  comment: MessageSquareIcon,
  message: MessageCircleIcon,
  conversation: MessageCircleIcon,
};
