import { describeTime, type EntityType, type SearchHit } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { SearchXIcon } from "lucide-react";
import { type CSSProperties, useState } from "react";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useGridKeys } from "@/hooks/use-grid-keys";
import { useKeyboardHeight } from "@/hooks/use-keyboard";
import { useSearch } from "@/hooks/use-search";
import { useClient } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOfPlace, newNameOf, newNames, sections, titleOf, typeNames } from "@/lib/links";
import { onlyOnPhones, type PlaceName, places, typeIcons } from "@/lib/navigation";
import { navigate } from "@/lib/route";
import { CreateDialog, openInvoice } from "./create-record";
import { Nothing } from "./nothing";
import { SearchField } from "./search-field";
import { Thumbnail } from "./thumbnail";

interface SearchProps {
  open: boolean;
  /** What is in it to begin with. */
  words?: string;
  onOpenChange: (open: boolean) => void;
}

/** Leads everywhere: to a page, to a record, or to something new. */
export function Search({ open, words = "", onOpenChange }: SearchProps) {
  const [creating, setCreating] = useState<EntityType>();
  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("Search")}
        description={t("Search in everything, go to a page or make something new.")}
        className="top-[calc(var(--top)+0.5rem)] sm:top-24 sm:max-w-3xl"
      >
        <Results words={words} onDone={() => onOpenChange(false)} onCreate={setCreating} />
      </CommandDialog>
      {creating && (
        <CreateDialog
          type={creating}
          open
          onOpenChange={(open) => !open && setCreating(undefined)}
          {...(creating === "invoice" && { onCreated: openInvoice })}
        />
      )}
    </>
  );
}

const pages = (Object.entries(places) as [PlaceName, (typeof places)[PlaceName]][]).filter(
  ([name]) => !onlyOnPhones.includes(name),
);
/** Files are added, not written, and so is what assets are made with. */
const creatable = Object.values(sections).filter((type) => type in newNames);

/** Next to each other, so that everything there is fits without scrolling. */
const tiles =
  "**:[[cmdk-group-items]]:grid **:[[cmdk-group-items]]:grid-cols-2 sm:**:[[cmdk-group-items]]:grid-cols-3 [&_[cmdk-item]>svg:last-child]:hidden";

const MAX_RECENT = 8;

const latestOf = (client: SyncClient, type: EntityType): SearchHit[] =>
  [...client.list(type)]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_RECENT)
    .map((entity) => ({
      id: entity.id,
      type,
      title: titleOf(entity),
      snippet: "",
      targetId: null,
    }));

interface ResultsProps {
  words: string;
  onDone: () => void;
  onCreate: (type: EntityType) => void;
}

function Results({ words: start, onDone, onCreate }: ResultsProps) {
  const [text, setText] = useState(start);
  const [only, setOnly] = useState<EntityType>();
  const { query, matches, related, offline } = useSearch(text, only);
  const client = useClient();
  /** Whoever chose a kind, and has not typed yet, probably looks for one of these. */
  const recent = only && !query ? latestOf(client, only) : [];
  const keyboard = useKeyboardHeight();
  const keys = useGridKeys(text !== "");
  const words = query.toLowerCase();
  const goTo = only ? [] : pages.filter(([, { title }]) => title.toLowerCase().startsWith(words));
  const create = creatable.filter(
    (type) =>
      (!only || type === only) &&
      newNameOf(type)
        .toLowerCase()
        .split(" ")
        .some((_, index, all) => all.slice(index).join(" ").startsWith(words)),
  );
  const offlineHint = offline && t("Offline: only what is on this device, and only exact words.");
  // What is about something similar is always a guess, and there is always something: it does not count as found.
  const isEmpty = matches?.length === 0 && !goTo.length && !create.length && query !== "";
  const open = (href: string) => {
    onDone();
    navigate(href);
  };

  const toGo = goTo.length > 0 && (
    <CommandGroup heading={t("Go to")} className={tiles}>
      {goTo.map(([name, { title, icon: Icon }]) => (
        <CommandItem key={name} value={`go ${name}`} onSelect={() => open(`/${name}`)}>
          <Icon className="text-muted-foreground" />
          <span className="truncate">{title}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
  const toCreate = create.length > 0 && (
    <CommandGroup heading={t("Create")} className={tiles}>
      {create.map((type) => {
        const Icon = typeIcons[type];
        return (
          <CommandItem
            key={type}
            value={`new ${type}`}
            aria-label={newNameOf(type)}
            onSelect={() => {
              onDone();
              onCreate(type);
            }}
          >
            {Icon && <Icon className="text-muted-foreground" />}
            <span className="truncate">{typeNames[type]}</span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );

  return (
    // The server and the device do the searching.
    <Command shouldFilter={false} label={t("Search")} {...keys}>
      <SearchField
        text={text}
        onTextChange={setText}
        type={only}
        onTypeChange={setOnly}
        onClose={onDone}
      />
      {/* Never much smaller than before somebody typed, so that the window does not jump. */}
      <CommandList
        style={{ "--room": `calc(100svh - var(--top) - ${keyboard}px - 6rem)` } as CSSProperties}
        className="max-h-[min(70vh,36rem,var(--room))] min-h-[min(50vh,24rem,var(--room))]"
      >
        {/* Before somebody types, both are suggestions. Making something comes first, because there are tabs or a sidebar for the rest. */}
        {!text && toCreate}
        {toGo}
        {text && toCreate}
        {recent.length > 0 && (
          <CommandGroup heading={t("Changed last")}>
            {recent.map((hit) => (
              <Hit key={hit.id} hit={hit} onOpen={open} />
            ))}
          </CommandGroup>
        )}
        {matches && matches.length > 0 && (
          <CommandGroup heading={t("Matches")}>
            {matches.map((hit) => (
              <Hit key={hit.id} hit={hit} onOpen={open} />
            ))}
          </CommandGroup>
        )}
        <div role="status">
          {isEmpty ? (
            // Always as high, so that nothing moves when what is similar follows.
            <div className="flex min-h-60">
              <Nothing
                icon={SearchXIcon}
                title={t("Nothing found for “{text}”", {
                  text: query.length > 40 ? `${query.slice(0, 40)}…` : query,
                })}
              >
                {offlineHint || t("Try other or fewer words.")}
              </Nothing>
            </div>
          ) : (
            <p className="px-4 py-3 text-muted-foreground text-sm empty:hidden">
              {matches?.length === 0 && `${t("Nothing contains these words.")} `}
              {offlineHint}
            </p>
          )}
        </div>
        {related.length > 0 && (
          <CommandGroup heading={t("About something similar")}>
            {related.map((hit) => (
              <Hit key={hit.id} hit={hit} onOpen={open} />
            ))}
          </CommandGroup>
        )}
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
      <CommandShortcut className="tracking-normal">
        {typeNames[hit.type]}
        {hit.at !== undefined && hit.at !== null && `, ${describeTime(hit.at)}`}
      </CommandShortcut>
    </CommandItem>
  );
}
