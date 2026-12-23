import type { EntityType, SearchHit } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useSearch } from "@/hooks/use-search";
import { useClient } from "@/hooks/use-sync";
import { hrefOfPlace, sections, typeNames } from "@/lib/links";
import { type PlaceName, places, typeIcons } from "@/lib/navigation";
import { CreateDialog } from "./create-record";
import { Thumbnail } from "./thumbnail";

interface SearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Leads everywhere: to a page, to a record, or to something new. */
export function Search({ open, onOpenChange }: SearchProps) {
  const [creating, setCreating] = useState<EntityType>();
  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Search"
        description="Search in everything, go to a page or make something new."
        className="top-4 sm:top-24 sm:max-w-xl"
      >
        <Results onDone={() => onOpenChange(false)} onCreate={setCreating} />
      </CommandDialog>
      {creating && (
        <CreateDialog
          type={creating}
          open
          onOpenChange={(open) => !open && setCreating(undefined)}
        />
      )}
    </>
  );
}

const pages = Object.entries(places) as [PlaceName, (typeof places)[PlaceName]][];
/** Files are added, not written. */
const creatable = Object.values(sections).filter((type) => type !== "file");

interface ResultsProps {
  onDone: () => void;
  onCreate: (type: EntityType) => void;
}

function Results({ onDone, onCreate }: ResultsProps) {
  const [text, setText] = useState("");
  const { query, matches, related, offline } = useSearch(text);
  const words = query.toLowerCase();
  const goTo = pages.filter(([, { title }]) => title.toLowerCase().startsWith(words));
  const create = creatable.filter((type) =>
    `new ${typeNames[type].toLowerCase()}`
      .split(" ")
      .some((_, index, all) => all.slice(index).join(" ").startsWith(words)),
  );
  const open = (href: string) => {
    onDone();
    location.hash = href;
  };

  return (
    // The server and the device do the searching.
    <Command shouldFilter={false} label="Search">
      <CommandInput
        placeholder="Search in everything"
        value={text}
        maxLength={500}
        onValueChange={setText}
      />
      <CommandList className="max-h-[min(60vh,32rem)]">
        {goTo.length > 0 && (
          <CommandGroup heading="Go to">
            {goTo.map(([name, { title, icon: Icon }]) => (
              <CommandItem key={name} value={`go ${name}`} onSelect={() => open(`#/${name}`)}>
                <Icon />
                {title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {create.length > 0 && (
          <CommandGroup heading="Create">
            {create.map((type) => (
              <CommandItem
                key={type}
                value={`new ${type}`}
                onSelect={() => {
                  onDone();
                  onCreate(type);
                }}
              >
                <PlusIcon />
                New {typeNames[type].toLowerCase()}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches && matches.length > 0 && (
          <CommandGroup heading="Matches">
            {matches.map((hit) => (
              <Hit key={hit.id} hit={hit} onOpen={open} />
            ))}
          </CommandGroup>
        )}
        {related.length > 0 && (
          <CommandGroup heading="About something similar">
            {related.map((hit) => (
              <Hit key={hit.id} hit={hit} onOpen={open} />
            ))}
          </CommandGroup>
        )}
        <div role="status" className="px-4 py-3 text-muted-foreground text-sm empty:hidden">
          {matches?.length === 0 && "Nothing contains these words. "}
          {offline && "Offline: only what is on this device, and only exact words."}
        </div>
      </CommandList>
    </Command>
  );
}

function Hit({ hit, onOpen }: { hit: SearchHit; onOpen: (href: string) => void }) {
  const client = useClient();
  const file = hit.type === "file" ? client.get(hit.id) : undefined;
  const Icon = typeIcons[hit.type];
  return (
    <CommandItem value={hit.id} onSelect={() => onOpen(hrefOfPlace(client, hit))}>
      {file ? (
        <Thumbnail file={file as LocalEntity<"file">} className="size-8" />
      ) : (
        Icon && <Icon />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{hit.title}</span>
        {hit.snippet && (
          <span className="truncate text-muted-foreground text-xs">{hit.snippet}</span>
        )}
      </span>
      <CommandShortcut className="tracking-normal">{typeNames[hit.type]}</CommandShortcut>
    </CommandItem>
  );
}
