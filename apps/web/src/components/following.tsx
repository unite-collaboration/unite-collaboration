import { displayName } from "@unite/contracts";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { follow, useFollowing } from "@/hooks/use-following";
import { useActors } from "@/hooks/use-sync";
import { colorOf } from "@/lib/faces";
import { language, t } from "@/lib/i18n";
import { useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";
import { Person, toneOf } from "./presence";

/** Around everything while somebody follows another person, in the colour of that one, with the way out. */
export function Following() {
  const { actorId, isHere } = useFollowing();
  const actors = useActors();
  const { section, id } = useAddress();
  const actor = actors.find((each) => each.id === actorId);
  if (!actor) return null;
  const name = displayName(actor, actors, language);
  const color = toneOf(colorOf(actors, actor.id));
  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center border-3"
      style={{ borderColor: color }}
    >
      <div
        role="status"
        className={cn(
          "pointer-events-auto flex h-10 max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border-2 bg-popover pr-1.5 pl-1.5 text-popover-foreground text-sm shadow-lg",
          // Above the field in which somebody writes a message.
          section === "messages" && id
            ? "mb-[calc(var(--bottom)+5.5rem)]"
            : "mb-[calc(var(--bottom)+1rem)]",
        )}
        style={{ borderColor: color }}
      >
        <Person actor={actor} />
        <span className="min-w-0 truncate font-medium">
          {isHere
            ? t("You follow {name}", { name })
            : t("{name} is not here at the moment", { name })}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("Stop following")}
          title={t("Stop following")}
          onClick={() => follow(undefined)}
        >
          <XIcon />
        </Button>
      </div>
    </div>
  );
}
