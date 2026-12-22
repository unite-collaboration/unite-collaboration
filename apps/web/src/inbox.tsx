import { CheckIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "./presence";
import { useInbox } from "./use-inbox";

export function Inbox() {
  const { items, done } = useInbox();
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-4 p-4 text-sm">
      <header className="flex items-center gap-2">
        <h2 className="mr-auto font-medium">Inbox</h2>
        {items.length > 1 && (
          <Button variant="outline" size="sm" onClick={() => done(items.map(({ id }) => id))}>
            Clear all
          </Button>
        )}
      </header>
      {items.length === 0 && <p className="mt-16 text-center">Nothing new.</p>}
      <ul aria-label="Notifications" className="grid gap-2 empty:hidden">
        {items.map(({ id, by, reason, title, href, text, at }) => (
          <li
            key={id}
            className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-foreground/10"
          >
            <a href={href} onClick={() => done([id])} className="grid min-w-0 flex-1 gap-1">
              <span className="flex flex-wrap items-center gap-1.5">
                {by && <Badge actor={by} />} {reason} <strong>{title}</strong>
                <time className="ml-auto text-muted-foreground text-xs" dateTime={at}>
                  {new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </span>
              {text && <span className="truncate text-muted-foreground">{text}</span>}
            </a>
            <Button variant="ghost" size="icon-sm" aria-label="Done" onClick={() => done([id])}>
              <CheckIcon />
            </Button>
          </li>
        ))}
      </ul>
    </main>
  );
}

/** Where a notification or an email leads: to what it is about. Until that has arrived, the inbox is here. */
export function OpenNews({ id }: { id: string }) {
  const { items, done } = useInbox();
  const href = items.find((item) => item.id === id)?.href;
  useEffect(() => {
    if (!href) return;
    done([id]);
    location.replace(href);
  }, [href]);
  return <Inbox />;
}
