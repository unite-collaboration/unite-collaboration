import type { EntityDataByType } from "@unite/contracts";
import {
  CalendarCheckIcon,
  CalendarClockIcon,
  FileInputIcon,
  FolderPlusIcon,
  type LucideIcon,
  ReceiptTextIcon,
  SunIcon,
} from "lucide-react";
import { t } from "./i18n";

type Automation = EntityDataByType["automation"];

/** What is for a record is started there. A file can be added on the spot, and for a meeting Claude takes the next one. */
export const canStartAlone = ({ recordType }: Automation) =>
  recordType === null || recordType === "file" || recordType === "meeting";

/** The one for files that nobody has said a place for. */
export const isForNewFiles = ({ occasion, recordType, startsItself }: Automation) =>
  occasion === "on_create" && recordType === "file" && startsItself;

export interface Template {
  id: string;
  icon: LucideIcon;
  data: Pick<Automation, "title" | "occasion" | "startsItself" | "asksFirst"> & Partial<Automation>;
  about: string;
  /** Something to know before it can work. */
  hint?: string;
  lines: string[];
}

/** To begin with. Each one can be changed as if somebody had written it. */
export const templates: Template[] = [
  {
    id: "prepare",
    icon: CalendarClockIcon,
    data: {
      title: t("Prepare meetings"),
      occasion: "before_meeting",
      recordType: "meeting",
      startsItself: true,
      asksFirst: false,
    },
    about: t("An agenda from open tasks and the last meeting."),
    lines: [
      t(
        "Read what the meeting is about, who takes part, and what came of the last one of its kind.",
      ),
      t("Find open tasks, projects and opportunities that belong to it."),
      t("Write a short agenda into its preparation, and link everything you name."),
      t("If no meeting is given, take the next one."),
    ],
  },
  {
    id: "debrief",
    icon: CalendarCheckIcon,
    data: {
      title: t("Debrief meetings"),
      occasion: "after_meeting",
      recordType: "meeting",
      startsItself: true,
      asksFirst: true,
    },
    about: t("Decisions and tasks from the transcript, once you have agreed."),
    lines: [
      t("Read the transcript and the notes."),
      t("Write down the decisions in the result, each with the time at which it was said."),
      t("Make a task of everything somebody has promised, with who does it and until when."),
      t("Link the meeting with the projects, companies and opportunities it was about."),
      t("If no meeting is given, take the last one."),
    ],
  },
  {
    id: "sort",
    icon: FileInputIcon,
    data: {
      title: t("Sort in files"),
      occasion: "on_create",
      recordType: "file",
      startsItself: true,
      asksFirst: true,
    },
    about: t("Drop a file into unite, and Claude finds out where it belongs."),
    lines: [
      t("Read the file and find out what it is."),
      t("Attach it to the company, contact, project or opportunity it belongs to."),
      t(
        "If it is a bill to us, record it as an expense with its amount, VAT, date and number, and attach the file.",
      ),
      t("Look first whether it is there already."),
    ],
  },
  {
    id: "begin",
    icon: FolderPlusIcon,
    data: {
      title: t("Begin what was accepted"),
      occasion: "on_status",
      recordType: "proposal",
      reaches: "accepted",
      startsItself: true,
      asksFirst: true,
    },
    about: t("A project with its first tasks, as soon as a proposal is accepted."),
    lines: [
      t("Read the proposal with its line items, and what we have talked about with this customer."),
      t(
        "Make a project for it with the company, the contact and the dates, and link the proposal.",
      ),
      t("Add the first tasks, with who does them and until when, as in similar projects."),
      t("Look first whether there is a project for it already."),
    ],
  },
  {
    id: "bills",
    icon: ReceiptTextIcon,
    data: {
      title: t("Record incoming invoices"),
      occasion: "schedule",
      startsItself: true,
      asksFirst: true,
      weekdays: [1],
      time: "08:00",
    },
    about: t("From your mailbox to the expenses, with the PDF."),
    hint: t(
      "For this, connect Claude with your mailbox in Claude itself. unite never gives it any emails.",
    ),
    lines: [
      t("Look through my mailbox for invoices we have received since the last time."),
      t(
        "Record each one as an expense with its amount, VAT, date, number and company, and attach the PDF.",
      ),
      t("Leave out what is there already: compare the number, the amount and the company."),
      t("Leave the invoices we write ourselves alone."),
    ],
  },
  {
    id: "daily",
    icon: SunIcon,
    data: {
      title: t("Prepare the daily"),
      occasion: "schedule",
      startsItself: true,
      asksFirst: false,
      weekdays: [1, 2, 3, 4, 5],
      time: "08:30",
    },
    about: t("What was done, what is due and what is stuck, before everybody meets."),
    lines: [
      t("Look at what was done since the last daily, what is due today and what is waiting."),
      t(
        "Write it into the preparation of today's daily, for each person. If there is none yet, make it.",
      ),
      t("Say what is overdue and what nobody is taking care of."),
    ],
  },
];
