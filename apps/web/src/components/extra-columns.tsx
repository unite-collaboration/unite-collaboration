import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ComponentType } from "react";
import { useClient } from "@/hooks/use-sync";
import { useNow } from "@/hooks/use-today";
import { useMeetingsChange, useStatementsChange } from "@/hooks/use-weight";
import { lastMet, nextMeeting } from "@/lib/contacts";
import { describeDay, timeOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { dayOfMeeting } from "@/lib/meetings";
import { companiesBehind } from "@/lib/statements";
import { NextStep } from "./next-step";
import { ProposalTotal } from "./proposal-total";

interface ExtraColumn {
  title: string;
  /** In rem. */
  width: number;
  isAmount?: boolean;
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
  idea: [
    {
      title: t("Companies"),
      width: 8,
      isAmount: true,
      isFirst: true,
      Cell: CompaniesBehind,
    },
  ],
};

/** How many different ones want an idea. */
function CompaniesBehind({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  useStatementsChange();
  return companiesBehind(client, entity.id).length;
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
