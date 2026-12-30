import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { BuildingIcon } from "lucide-react";
import type { ComponentType } from "react";
import { useRunsOf } from "@/hooks/use-automations";
import { useClient } from "@/hooks/use-sync";
import { useNow } from "@/hooks/use-today";
import { useMeetingsChange, useStatementsChange } from "@/hooks/use-weight";
import { type Automation, stateOfRun } from "@/lib/automations";
import { lastMet, nextMeeting } from "@/lib/contacts";
import { describeDay, timeOf } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { dayOfMeeting } from "@/lib/meetings";
import { describeOccasion } from "@/lib/schedule";
import { companiesBehind } from "@/lib/statements";
import { Ago } from "./ago";
import { NextStep } from "./next-step";
import { ProposalTotal } from "./proposal-total";
import { RunStateName } from "./run-card";
import { StartButton } from "./start-button";

interface ExtraColumn {
  title: string;
  /** In rem. */
  width: number;
  isAmount?: boolean;
  /** What is in it says enough, such as a button. */
  isTitleHidden?: boolean;
  /** Where there are no columns, below the title with everything else, and not beside it. */
  isBelow?: boolean;
  /** Next to the title, because it matters more than any field. */
  isFirst?: boolean;
  Cell: ComponentType<{ entity: LocalEntity }>;
}

/** What a list says about a record that is not in one of its fields, because it follows from others. */
export const extraColumns: Partial<Record<EntityType, ExtraColumn[]>> = {
  proposal: [
    {
      title: t("Total"),
      width: 8,
      isAmount: true,
      Cell: ({ entity }) => <ProposalTotal proposal={entity} />,
    },
  ],
  opportunity: [
    {
      title: t("Next step"),
      width: 16,
      isFirst: true,
      Cell: ({ entity }) => <NextStep id={entity.id} />,
    },
  ],
  contact: [
    { title: t("Last meeting"), width: 8, isFirst: true, Cell: LastMet },
    { title: t("Next meeting"), width: 8, isFirst: true, Cell: NextMeeting },
  ],
  automation: [
    { title: t("When"), width: 13.5, isFirst: true, isBelow: true, Cell: Occasion },
    { title: t("Last time"), width: 13.5, isFirst: true, isBelow: true, Cell: LastRun },
    {
      title: t("Start"),
      width: 6.75,
      isTitleHidden: true,
      isAmount: true,
      isFirst: true,
      Cell: ({ entity }) => (
        // No row is higher than the others.
        <span className="-my-1.5 inline-flex">
          <StartButton automation={entity as Automation} variant="outline" />
        </span>
      ),
    },
  ],
  idea: [
    {
      title: t("Companies"),
      width: 8,
      isAmount: true,
      isFirst: true,
      isBelow: true,
      Cell: CompaniesBehind,
    },
  ],
};

function Occasion({ entity }: { entity: LocalEntity }) {
  const { data } = entity as Automation;
  const isPaused = data.occasion === "schedule" && !data.startsItself;
  return (
    <span className="block truncate">
      {describeOccasion(data)}
      {isPaused && ` · ${t("Paused")}`}
    </span>
  );
}

/** Whether Claude is at it, or how it ended. */
function LastRun({ entity }: { entity: LocalEntity }) {
  const [last] = useRunsOf(entity.id);
  if (!last) return null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <RunStateName state={stateOfRun(last)} className="shrink-0" />
      <Ago at={last.createdAt} className="min-w-0 truncate text-muted-foreground text-xs" />
    </span>
  );
}

/** How many different ones want an idea. */
function CompaniesBehind({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  useStatementsChange();
  const count = companiesBehind(client, entity.id).length;
  if (!count) return null;
  return (
    <span
      className="inline-flex items-center gap-1"
      title={n(count, "{n} company", "{n} companies")}
    >
      <BuildingIcon aria-hidden="true" className="size-3.5 @lg:hidden" />
      {count}
    </span>
  );
}

function LastMet({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  const moment = useNow();
  useMeetingsChange();
  const day = lastMet(client, entity.id, moment);
  return (
    <>
      <InWords>{t("Last meeting")}</InWords>
      {day ? describeDay(day, moment.today) : t("Never")}
    </>
  );
}

function NextMeeting({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  const moment = useNow();
  useMeetingsChange();
  const next = nextMeeting(client, entity.id, moment)?.data;
  if (!next) return null;
  return (
    <>
      <InWords>{t("Next meeting")}</InWords>
      {describeDay(dayOfMeeting(next) ?? "", moment.today)}
      {next.startsAt && dayOfMeeting(next) === moment.today && `, ${timeOf(next.startsAt)}`}
    </>
  );
}

/** Where there are no columns, a date has to say what it is about. */
const InWords = ({ children }: { children: string }) => (
  <span aria-hidden="true" className="mr-1.5 text-muted-foreground @lg:hidden">
    {children}
  </span>
);
