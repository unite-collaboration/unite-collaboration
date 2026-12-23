import { displayName } from "@unite/contracts";
import { CheckIcon } from "lucide-react";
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
import { useActors } from "@/hooks/use-sync";
import { Person } from "./presence";

type News = ReturnType<typeof useInbox>["items"];

/** What happened, who did it, and where it leads. */
export function NewsList({ items }: { items: News }) {
  const { done } = useInbox();
  const actors = useActors();
  return (
    <ul aria-label="Notifications" className="flex flex-col empty:hidden">
      {items.map(({ id, by, reason, title, href, text, at }) => (
        <li key={id} className="relative">
          <Item size="xs" className="pr-12" render={<a href={href} onClick={() => done([id])} />}>
            {by && (
              <ItemMedia>
                <Person actor={by} />
              </ItemMedia>
            )}
            <ItemContent className="min-w-0">
              <ItemTitle className="line-clamp-2 block font-normal">
                <span className="font-medium">{by && displayName(by, actors)}</span> {reason}{" "}
                <span className="font-medium">{title}</span>
              </ItemTitle>
              {text && <ItemDescription className="line-clamp-1">{text}</ItemDescription>}
              <time className="text-muted-foreground text-xs" dateTime={at}>
                {new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </ItemContent>
          </Item>
          <ItemActions className="absolute top-1/2 right-2 -translate-y-1/2">
            <Button variant="ghost" size="icon-sm" aria-label="Done" onClick={() => done([id])}>
              <CheckIcon />
            </Button>
          </ItemActions>
        </li>
      ))}
    </ul>
  );
}
