import { type EntityDataByType, type EntityType, stepOfMeeting } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  ArrowRightCircleIcon,
  BoxIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CirclePauseIcon,
  CirclePlayIcon,
  CircleXIcon,
  ClipboardListIcon,
  ClockIcon,
  CloudIcon,
  FilePenLineIcon,
  FileSignatureIcon,
  HandshakeIcon,
  InboxIcon,
  type LucideIcon,
  MegaphoneIcon,
  NotebookPenIcon,
  OctagonXIcon,
  PencilLineIcon,
  RotateCcwIcon,
  SearchCheckIcon,
  SendIcon,
  SignatureIcon,
  SparklesIcon,
  SunIcon,
  TrophyIcon,
  TruckIcon,
  UserCheckIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
import { now } from "@/hooks/use-today";

export type Tone = "gray" | "blue" | "violet" | "amber" | "green" | "red";

export interface Look {
  tone: Tone;
  icon?: LucideIcon;
}

/**
 * How the options of a field look, everywhere they appear. Colours mean the same in every list: gray has
 * not begun, blue goes on, amber waits for something, green has worked out, and red has not.
 */
const looks: Record<string, Record<string, Look>> = {
  status: {
    // Tasks
    inbox: { tone: "gray", icon: InboxIcon },
    next: { tone: "blue", icon: ArrowRightCircleIcon },
    waiting: { tone: "amber", icon: ClockIcon },
    someday: { tone: "violet", icon: CloudIcon },
    done: { tone: "green", icon: CircleCheckIcon },
    // Ideas
    open: { tone: "gray", icon: CircleDashedIcon },
    // Goals
    reached: { tone: "green", icon: TrophyIcon },
    dropped: { tone: "red", icon: CircleXIcon },
    // Projects
    planned: { tone: "gray", icon: CircleDashedIcon },
    active: { tone: "blue", icon: CirclePlayIcon },
    paused: { tone: "amber", icon: CirclePauseIcon },
    // Proposals
    draft: { tone: "gray", icon: PencilLineIcon },
    sent: { tone: "blue", icon: SendIcon },
    revised: { tone: "amber", icon: FilePenLineIcon },
    accepted: { tone: "green", icon: CircleCheckIcon },
    declined: { tone: "red", icon: CircleXIcon },
    // Invoices
    issued: { tone: "blue", icon: SendIcon },
    paid: { tone: "green", icon: CircleCheckIcon },
    cancelled: { tone: "red", icon: CircleXIcon },
    // Meetings
    created: { tone: "gray", icon: CircleDashedIcon },
    prepared: { tone: "blue", icon: ClipboardListIcon },
    // Not a status, but what follows from the clock, see `stepOfMeeting`.
    held: { tone: "violet", icon: NotebookPenIcon },
    debriefed: { tone: "green", icon: CircleCheckIcon },
  },
  stage: {
    lead: { tone: "gray", icon: SparklesIcon },
    qualified: { tone: "blue", icon: SearchCheckIcon },
    proposal: { tone: "violet", icon: FileSignatureIcon },
    negotiation: { tone: "amber", icon: HandshakeIcon },
    won: { tone: "green", icon: TrophyIcon },
    lost: { tone: "red", icon: CircleXIcon },
  },
  kind: {
    lead: { tone: "blue", icon: SparklesIcon },
    customer: { tone: "green", icon: UserCheckIcon },
    partner: { tone: "violet", icon: HandshakeIcon },
    supplier: { tone: "amber", icon: TruckIcon },
  },
  type: {
    daily: { tone: "amber", icon: SunIcon },
    retro: { tone: "violet", icon: RotateCcwIcon },
    internal: { tone: "gray", icon: UsersIcon },
    external: { tone: "blue", icon: HandshakeIcon },
  },
  roles: {
    champion: { tone: "green", icon: MegaphoneIcon },
    decider: { tone: "blue", icon: SignatureIcon },
    blocker: { tone: "red", icon: OctagonXIcon },
    user: { tone: "gray", icon: UserIcon },
  },
  area: {
    product: { tone: "violet", icon: BoxIcon },
    sales: { tone: "green", icon: HandshakeIcon },
    communication: { tone: "blue", icon: MegaphoneIcon },
    organisation: { tone: "gray", icon: UsersIcon },
  },
};

export const lookOf = (field: string, option: string): Look =>
  looks[field]?.[option] ?? { tone: "gray" };

/** The field that says how far a record is, or what it is. */
const states: Partial<Record<EntityType, string>> = {
  task: "status",
  project: "status",
  meeting: "status",
  proposal: "status",
  invoice: "status",
  opportunity: "stage",
  company: "kind",
  goal: "status",
  idea: "status",
};

export function stateOf({ type, data }: Pick<LocalEntity, "type" | "data">) {
  const field = states[type];
  if (!field) return undefined;
  const option =
    type === "meeting"
      ? stepOfMeeting(data as EntityDataByType["meeting"], now())
      : String((data as unknown as Record<string, unknown>)[field]);
  return { field, option, ...lookOf(field, option) };
}

/** Written out, because Tailwind has to find them. */
export const badgeTones: Record<Tone, string> = {
  gray: "bg-tone-gray/10 text-tone-gray",
  blue: "bg-tone-blue/10 text-tone-blue",
  violet: "bg-tone-violet/10 text-tone-violet",
  amber: "bg-tone-amber/12 text-tone-amber",
  green: "bg-tone-green/10 text-tone-green",
  red: "bg-tone-red/10 text-tone-red",
};

export const textTones: Record<Tone, string> = {
  gray: "text-tone-gray",
  blue: "text-tone-blue",
  violet: "text-tone-violet",
  amber: "text-tone-amber",
  green: "text-tone-green",
  red: "text-tone-red",
};

/** The background of a whole column. */
export const columnTones: Record<Tone, string> = {
  gray: "bg-tone-gray/6",
  blue: "bg-tone-blue/6",
  violet: "bg-tone-violet/6",
  amber: "bg-tone-amber/8",
  green: "bg-tone-green/6",
  red: "bg-tone-red/6",
};
