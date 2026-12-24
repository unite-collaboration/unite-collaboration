import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ComponentType } from "react";
import { useClient } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { useMeetingsChange, useStatementsChange } from "@/hooks/use-weight";
import { lastMet } from "@/lib/contacts";
import { describeDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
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
export const extraColumns: Partial<Record<EntityType, ExtraColumn>> = {
  proposal: {
    title: t("Total"),
    width: 8,
    isAmount: true,
    Cell: ({ entity }) => <ProposalTotal proposal={entity} />,
  },
  opportunity: {
    title: t("Next step"),
    width: 16,
    isFirst: true,
    Cell: ({ entity }) => <NextStep id={entity.id} />,
  },
  contact: { title: t("Last meeting"), width: 9.5, Cell: LastMet },
  idea: {
    title: t("Companies"),
    width: 8,
    isAmount: true,
    isFirst: true,
    Cell: CompaniesBehind,
  },
};

/** How many different ones want an idea. */
function CompaniesBehind({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  useStatementsChange();
  return companiesBehind(client, entity.id).length;
}

function LastMet({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  const today = useToday();
  useMeetingsChange();
  const day = lastMet(client, entity.id, today);
  return day ? describeDay(day, today) : null;
}
