import { displayName } from "@unite/contracts";
import { BotIcon, CheckIcon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { useInbox } from "@/hooks/use-inbox";
import { useSwipe } from "@/hooks/use-swipe";
import { useActors } from "@/hooks/use-sync";
import { offerUndo } from "@/hooks/use-undo";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { Person } from "./presence";
import { RecordBadge } from "./record-badge";
import { SwipeHint } from "./swipe-hint";

type News = ReturnType<typeof useInbox>["items"];

/** What happened, who did it, and where it leads. */
export function NewsList({ items }: { items: News }) {
  return (
    <ul aria-label={t("Notifications")} className="-mx-3 flex flex-col empty:hidden">
      {items.map((item) => (
        <NewsItem key={item.id} item={item} />
      ))}
    </ul>
  );
}

function NewsItem({ item }: { item: News[number] }) {
  const { read, done } = useInbox();
  const actors = useActors();
  const { id, by, reason, title, href, text, at, whole, isUnread, isDone } = item;
  const Icon = isDone ? Undo2Icon : CheckIcon;
  const { handlers, pulled, isEnough } = useSwipe(() => {
    done([id], !isDone);
    offerUndo(isDone ? t("Open again: {title}", { title }) : t("Done: {title}", { title }), () =>
      done([id], isDone),
    );
  });
  return (
    <li
      className="relative touch-pan-y"
      style={pulled ? { translate: `${pulled}px` } : undefined}
      {...handlers}
    >
      <Item size="xs" className="pr-12" render={<a href={href} onClick={() => read(item)} />}>
        <ItemMedia>
          {by ? <Person actor={by} /> : <BotIcon aria-hidden="true" className="size-5" />}
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle
            className={cn("line-clamp-2 block font-normal", !isUnread && "text-muted-foreground")}
          >
            {by && <span className="font-medium">{displayName(by, actors, language)} </span>}
            {reason} <span className="font-medium">{title}</span>
          </ItemTitle>
          {text && <ItemDescription className="line-clamp-1">{text}</ItemDescription>}
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-xs">
            {isUnread && !isDone && (
              <span className="size-2 rounded-full bg-tone-blue">
                <span className="sr-only">{t("Unread")}</span>
              </span>
            )}
            <Ago at={at} />
            {whole && <RecordBadge entity={whole} />}
          </span>
        </ItemContent>
      </Item>
      <ItemActions className="absolute top-1/2 right-2 -translate-y-1/2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={isDone ? t("Back to the inbox") : t("Done")}
          title={isDone ? t("Back to the inbox") : t("Done")}
          onClick={() => done([id], !isDone)}
        >
          <Icon />
        </Button>
      </ItemActions>
      <SwipeHint icon={Icon} pulled={pulled} isEnough={isEnough} />
    </li>
  );
}
