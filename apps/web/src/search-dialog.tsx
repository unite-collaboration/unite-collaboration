import type { SearchHit } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { hrefOf, typeNames } from "./links";
import { Thumbnail } from "./thumbnail";
import { useSync } from "./use-sync";

const TYPING_MS = 150;

export function Search() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen(true);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <SearchIcon data-icon="inline-start" /> Search
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-4 max-h-[calc(100dvh-2rem)] translate-y-0 content-start gap-3 overflow-y-auto p-4 sm:top-24 sm:max-h-[70vh] sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <Results onOpen={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

interface Found {
  matches: SearchHit[];
  offline: boolean;
}

function Results({ onOpen }: { onOpen: () => void }) {
  const client = useSync();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found>();
  const [related, setRelated] = useState<SearchHit[]>([]);
  const query = text.trim();

  useEffect(() => {
    setRelated([]);
    if (!query) {
      setFound(undefined);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const result = await client.search(query);
      if (!active) return;
      setFound(result);
      // Takes longer, so it follows. Nobody should have to wait for it.
      const more = await client.related(query);
      if (!active) return;
      const known = new Set(result.matches.map(({ id }) => id));
      setRelated(more.related.filter(({ id }) => !known.has(id)));
    }, TYPING_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, query]);

  return (
    <>
      <Input
        type="search"
        aria-label="Search"
        placeholder="Search in everything"
        value={text}
        maxLength={500}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          const [first] = found?.matches ?? [];
          if (event.key !== "Enter" || !first) return;
          location.hash = linkOf(client, first);
          onOpen();
        }}
      />
      <div aria-live="polite" className="grid gap-4">
        {found?.offline && (
          <p className="text-muted-foreground text-xs">
            Offline: only what is on this device, and only exact words.
          </p>
        )}
        {found && !found.matches.length && (
          <p className="text-muted-foreground">Nothing contains these words.</p>
        )}
        {found && <Hits hits={found.matches} label="Matches" onOpen={onOpen} />}
        {related.length > 0 && (
          <section className="grid gap-1">
            <h2 className="px-2 text-muted-foreground text-xs">About something similar</h2>
            <Hits hits={related} label="Related" onOpen={onOpen} />
          </section>
        )}
      </div>
    </>
  );
}

/** Comments are shown on the page of what they are about. */
const linkOf = (client: SyncClient, hit: SearchHit) =>
  hrefOf((hit.type === "comment" && client.get(hit.targetId ?? "")) || hit);

function Hits({ hits, label, onOpen }: { hits: SearchHit[]; label: string; onOpen: () => void }) {
  const client = useSync();
  return (
    <ul aria-label={label} className="grid gap-1 empty:hidden">
      {hits.map((hit) => {
        const file = hit.type === "file" ? client.get(hit.id) : undefined;
        return (
          <li key={hit.id}>
            <a
              href={linkOf(client, hit)}
              onClick={onOpen}
              className="flex items-start gap-3 rounded-xl p-2 outline-none hover:bg-muted focus-visible:bg-muted"
            >
              {file && (
                <Thumbnail file={file as LocalEntity<"file">} className="size-10 rounded-lg" />
              )}
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium">{hit.title}</span>
                  <Badge variant="secondary" className="ml-auto">
                    {typeNames[hit.type]}
                  </Badge>
                </span>
                {hit.snippet && (
                  <span className="line-clamp-2 break-words text-muted-foreground text-xs">
                    {hit.snippet}
                  </span>
                )}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
