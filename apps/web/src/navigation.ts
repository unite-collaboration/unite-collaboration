import type { EntityType } from "@unite/contracts";
import {
  BanknoteIcon,
  BuildingIcon,
  CalendarIcon,
  ChartLineIcon,
  CircleCheckIcon,
  ContactIcon,
  FileSignatureIcon,
  FileTextIcon,
  FolderIcon,
  InboxIcon,
  type LucideIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  PaperclipIcon,
  RepeatIcon,
  SettingsIcon,
  SunIcon,
  TargetIcon,
  Trash2Icon,
} from "lucide-react";

export interface Place {
  title: string;
  icon: LucideIcon;
}

/**
 * Every place in the app, by the first part of its address. The sidebar, the breadcrumbs and the command
 * menu all read it from here, so that a place is called the same everywhere.
 */
export const places = {
  today: { title: "Today", icon: SunIcon },
  inbox: { title: "Inbox", icon: InboxIcon },
  messages: { title: "Messages", icon: MessagesSquareIcon },
  tasks: { title: "Tasks", icon: CircleCheckIcon },
  projects: { title: "Projects", icon: FolderIcon },
  meetings: { title: "Meetings", icon: CalendarIcon },
  documents: { title: "Documents", icon: FileTextIcon },
  files: { title: "Files", icon: PaperclipIcon },
  companies: { title: "Companies", icon: BuildingIcon },
  contacts: { title: "Contacts", icon: ContactIcon },
  opportunities: { title: "Opportunities", icon: TargetIcon },
  proposals: { title: "Proposals", icon: FileSignatureIcon },
  liquidity: { title: "Liquidity", icon: ChartLineIcon },
  payments: { title: "Payments", icon: BanknoteIcon },
  "recurring-payments": { title: "Recurring payments", icon: RepeatIcon },
  trash: { title: "Trash", icon: Trash2Icon },
  settings: { title: "Settings", icon: SettingsIcon },
} as const satisfies Record<string, Place>;

export type PlaceName = keyof typeof places;

/** What is in the sidebar, from what is about this person to what is about the company. */
export const navigation: { label?: string; places: PlaceName[] }[] = [
  { places: ["today", "inbox", "messages"] },
  { label: "Work", places: ["tasks", "projects", "meetings", "documents", "files"] },
  { label: "Customers", places: ["companies", "contacts", "opportunities", "proposals"] },
  { label: "Finance", places: ["liquidity", "payments", "recurring-payments"] },
];

/** Out of the way at the bottom. */
export const secondary: PlaceName[] = ["trash", "settings"];

export const typeIcons: Partial<Record<EntityType, LucideIcon>> = {
  task: CircleCheckIcon,
  project: FolderIcon,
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
  message: MessagesSquareIcon,
  conversation: MessagesSquareIcon,
};
