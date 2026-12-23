import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  CheckIcon,
  CloudOffIcon,
  type LucideIcon,
  PencilLineIcon,
  RefreshCwIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useSaving } from "@/hooks/use-saving";
import { useActors } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { Ago } from "./ago";

/**
 * Whether the own changes have arrived. Whoever only looks at a record sees who changed it last instead.
 * Quiet, because most of the time everything is as it should be.
 */
export function SavingState({ entity }: { entity?: LocalEntity | undefined }) {
  const { state, pendingCount } = useSaving();
  const waiting = pendingCount > 0 && t("{n} to sync", { n: pendingCount });
  return (
    // Only what is out of the ordinary is read out by itself.
    <div className="shrink-0">
      <div role="status" className="contents">
        {state === "offline" && (
          <Quiet icon={CloudOffIcon}>{[t("Offline"), waiting].filter(Boolean).join(", ")}</Quiet>
        )}
        {state === "saving" && <Quiet icon={RefreshCwIcon}>{t("Saving…")}</Quiet>}
      </div>
      {entity && state === "saved" && <Quiet icon={CheckIcon}>{t("Saved")}</Quiet>}
      {entity && !state && (
        // On a phone, only what happens right now is worth the room.
        <div className="max-md:hidden">
          <LastEdit entity={entity} />
        </div>
      )}
    </div>
  );
}

function LastEdit({ entity }: { entity: LocalEntity }) {
  const actors = useActors();
  const actor = actors.find(({ id }) => id === entity.updatedBy);
  return (
    <Quiet icon={PencilLineIcon}>
      {t("Edited")} <Ago at={entity.updatedAt} />
      {actor && ` ${t("by {name}", { name: displayName(actor, actors, language) })}`}
    </Quiet>
  );
}

const Quiet = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <span className="flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-muted-foreground/80 text-xs max-md:border-transparent max-md:px-1">
    <Icon aria-hidden="true" className="size-3 shrink-0" />
    <span className="max-md:sr-only">{children}</span>
  </span>
);
