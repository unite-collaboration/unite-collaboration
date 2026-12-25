import type { LocalEntity } from "@unite/sync";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { OutlookPart } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { useClient } from "@/hooks/use-sync";
import { shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { RecordRow } from "./record-rows";
import { Topic } from "./topic";

const MAX = 6;

interface OutlookListProps {
  icon: LucideIcon;
  title: string;
  href: string;
  parts: readonly OutlookPart[];
  /** What it adds up to. */
  note?: string;
  /** Said as long as there is nothing. */
  empty: string;
}

/** What a sum consists of, so that nobody has to believe it. */
export function OutlookList({ parts, note, empty, ...topic }: OutlookListProps) {
  const client = useClient();
  const money = useMoney();
  const [isLong, setIsLong] = useState(false);
  const hidden = isLong ? 0 : Math.max(0, parts.length - MAX);
  return (
    <Topic count={parts.length} {...topic}>
      {!parts.length && <p className="px-4 py-3 text-muted-foreground">{empty}</p>}
      {note && parts.length > 0 && (
        <p className="border-b bg-muted/60 px-4 py-2 text-muted-foreground text-xs">{note}</p>
      )}
      <ul className="divide-y empty:hidden">
        {parts.slice(0, isLong ? undefined : MAX).map((part) => {
          const entity = client.get(part.id) as LocalEntity | undefined;
          return (
            entity && (
              <RecordRow
                key={part.id}
                entity={entity}
                action={
                  <span className="flex shrink-0 flex-col items-end pr-2 text-right tabular-nums">
                    <span className="font-medium">{money(part.amount, 0)}</span>
                    {part.probability < 100 && (
                      <span className="text-muted-foreground text-xs">
                        {t("{n}% of {amount}", {
                          n: part.probability,
                          amount: money(part.full, 0),
                        })}
                      </span>
                    )}
                  </span>
                }
              >
                <Note part={part} company={titleOf(client.get(part.companyId ?? ""))} />
              </RecordRow>
            )
          );
        })}
      </ul>
      {hidden > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="m-1 self-start text-muted-foreground"
          onClick={() => setIsLong(true)}
        >
          {t("Show more ({n})", { n: hidden })}
        </Button>
      )}
    </Topic>
  );
}

function Note({ part, company }: { part: OutlookPart; company: string }) {
  const { on, isOverdue, count } = part;
  const when = !on
    ? t("no date yet")
    : isOverdue
      ? t("Overdue since {day}", { day: shortDay(on) })
      : count > 1
        ? t("{n} times, from {day}", { n: count, day: shortDay(on) })
        : shortDay(on);
  return (
    <span className="pl-6 text-muted-foreground text-xs">
      {company && `${company} · `}
      <span className={cn(isOverdue && "text-tone-red")}>{when}</span>
    </span>
  );
}
