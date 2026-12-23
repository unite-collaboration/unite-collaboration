import type { EntityType } from "@unite/contracts";
import {
  AudioLinesIcon,
  BanknoteIcon,
  BuildingIcon,
  CalendarIcon,
  ChartLineIcon,
  CircleCheckIcon,
  ContactIcon,
  FileSignatureIcon,
  FileTextIcon,
  FolderIcon,
  GoalIcon,
  InboxIcon,
  LightbulbIcon,
  type LucideIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  MessageSquareQuoteIcon,
  PaperclipIcon,
  RepeatIcon,
  ScaleIcon,
  SettingsIcon,
  SunIcon,
  TargetIcon,
  Trash2Icon,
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
  today: { title: t("Today"), icon: SunIcon },
  inbox: { title: t("Inbox"), icon: InboxIcon },
  messages: { title: t("Messages"), icon: MessageCircleIcon },
  tasks: { title: t("Tasks"), icon: CircleCheckIcon },
  projects: { title: t("Projects"), icon: FolderIcon },
  goals: { title: t("Goals"), icon: GoalIcon },
  meetings: { title: t("Meetings"), icon: CalendarIcon },
  decisions: { title: t("Decisions"), icon: ScaleIcon },
  documents: { title: t("Documents"), icon: FileTextIcon },
  files: { title: t("Files"), icon: PaperclipIcon },
  companies: { title: t("Companies"), icon: BuildingIcon },
  contacts: { title: t("Contacts"), icon: ContactIcon },
  opportunities: { title: t("Opportunities"), icon: TargetIcon },
  proposals: { title: t("Proposals"), icon: FileSignatureIcon },
  ideas: { title: t("Ideas"), icon: LightbulbIcon },
  feedback: { title: t("Feedback"), icon: MessageSquareQuoteIcon },
  liquidity: { title: t("Liquidity"), icon: ChartLineIcon },
  payments: { title: t("Payments"), icon: BanknoteIcon },
  "recurring-payments": { title: t("Recurring payments"), icon: RepeatIcon },
  trash: { title: t("Trash"), icon: Trash2Icon },
  settings: { title: t("Settings"), icon: SettingsIcon },
} as const satisfies Record<string, Place>;

export type PlaceName = keyof typeof places;

/** What is in the sidebar, from what is about this person to what is about the company. */
export const navigation: { label?: string; places: PlaceName[] }[] = [
  { places: ["today", "inbox", "messages"] },
  {
    label: t("Work"),
    places: ["tasks", "projects", "goals", "meetings", "decisions", "documents", "files"],
  },
  { label: t("Customers"), places: ["companies", "contacts", "opportunities", "proposals"] },
  { label: t("Product"), places: ["ideas", "feedback"] },
  { label: t("Finance"), places: ["liquidity", "payments", "recurring-payments"] },
];

/** Out of the way at the bottom. */
export const secondary: PlaceName[] = ["trash", "settings"];

export const typeIcons: Partial<Record<EntityType, LucideIcon>> = {
  task: CircleCheckIcon,
  project: FolderIcon,
  goal: GoalIcon,
  idea: LightbulbIcon,
  feedback: MessageSquareQuoteIcon,
  decision: ScaleIcon,
  transcript: AudioLinesIcon,
  meeting: CalendarIcon,
  document: FileTextIcon,
  file: PaperclipIcon,
  company: BuildingIcon,
  contact: ContactIcon,
  opportunity: TargetIcon,
  proposal: FileSignatureIcon,
  payment: BanknoteIcon,
  recurring_payment: RepeatIcon,
  comment: MessageSquareIcon,
  message: MessageCircleIcon,
  conversation: MessageCircleIcon,
};
