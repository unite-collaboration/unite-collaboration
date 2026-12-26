import { isForecast } from "@unite/contracts";
import { today } from "@/hooks/use-today";
import type { Movement } from "@/lib/finances";
import { locale, t } from "@/lib/i18n";
import { CreateDialog } from "./create-record";

export const longDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, { dateStyle: "long" });

interface SingleDateDialogProps {
  entity: Movement;
  /** Which of its dates. */
  on: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** One date of what comes again and again turns out differently, or the bill for a forecast is here. */
export function SingleDateDialog({ entity, on, ...dialog }: SingleDateDialogProps) {
  const { id, type, data } = entity;
  const { title, category, companyId, contactId, projectId } = data;
  const isBill = isForecast(data);
  return (
    <CreateDialog
      type={type}
      preset={{
        title,
        category,
        companyId,
        contactId,
        projectId,
        ...("proposalId" in data && { proposalId: data.proposalId }),
        recurringId: id,
        recurringOn: on,
      }}
      suggest={{
        amount: (data.amount / 100).toFixed(2),
        tax: (data.tax / 100).toFixed(2),
        // What the bill says is not known here, but it has only just come.
        dueOn: isBill ? today() : on,
      }}
      title={
        isBill ? t("Bill instead of the forecast for {day}", { day: longDay(on) }) : longDay(on)
      }
      description={
        isBill
          ? t(
              "Enter what the bill says and attach it. It takes the place of the forecast. An amount of 0 skips it.",
            )
          : t("Only this date changes. An amount of 0 skips it.")
      }
      {...dialog}
    />
  );
}
