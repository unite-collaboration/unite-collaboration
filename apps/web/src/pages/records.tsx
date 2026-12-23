import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { SearchIcon, SearchXIcon } from "lucide-react";
import { useMemo } from "react";
import { CreateButton } from "@/components/create-record";
import { DocumentRows } from "@/components/document-rows";
import { DocumentTable } from "@/components/document-table";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { RecentDocuments } from "@/components/recent-documents";
import { RecordBoard } from "@/components/record-board";
import { RecordTable } from "@/components/record-table";
import { Toolbar, Views } from "@/components/toolbar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useSorting } from "@/hooks/use-sorting";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { fieldOf, nameOfOption } from "@/lib/fields";
import { sectionOf } from "@/lib/links";
import { arrange, boardOf, filterOf, type ListFilter, viewsOf } from "@/lib/lists";
import { type PlaceName, places } from "@/lib/navigation";
import { setQuery, useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";

/** What belongs into each list, for as long as it is empty. */
const purposes: Partial<Record<EntityType, string>> = {
  project: "Bring tasks, documents and meetings that belong together into one place.",
  meeting: "Plan who meets when, and write down together what comes out of it.",
  document: "Write together, and put documents inside each other.",
  company: "Everyone you work with, and everything that belongs to them.",
  contact: "The people behind the companies, or on their own.",
  opportunity: "What could become a contract, from the first talk to the decision.",
  proposal: "What you offer and for how much, with a number of its own.",
  payment: "What comes in and goes out once. It becomes part of the forecast.",
  recurring_payment: "Rent, salaries and subscriptions. They become part of the forecast.",
};

function useListFilter(): ListFilter {
  const params = new URLSearchParams(useAddress().query);
  return {
    view: params.get("view") ?? "",
    only: params.get("only") ?? "",
    find: params.get("find") ?? "",
  };
}

/** The list of any type. */
export function RecordsPage({ type }: { type: EntityType }) {
  const all = useList(type) as readonly LocalEntity[];
  const filter = useListFilter();
  const { view, find } = filter;
  const only = boardOf(type) && !view ? "" : filter.only;
  const today = useToday();
  const rows = useMemo(
    () => arrange(type, all, { view, only, find }, today),
    [type, all, view, only, find, today],
  );
  const entities = useMemo(() => rows.map(({ entity }) => entity), [rows]);
  const depths = useMemo(
    () => new Map(rows.map(({ entity, depth }) => [entity.id, depth])),
    [rows],
  );
  const { title, icon } = places[sectionOf(type) as PlaceName];
  const { query } = useAddress();
  const search = query && `?${query}`;
  const isBoard = boardOf(type) !== undefined && !view;
  const { sorted, sorting } = useSorting(type, entities);
  const isOutline = type === "document" && !view;

  return (
    <Page
      title={title}
      layout={isBoard && all.length > 0 ? "screen" : "wide"}
      actions={<CreateButton type={type} />}
    >
      {all.length > 0 && <ListToolbar type={type} filter={filter} isBoard={isBoard} />}
      {all.length === 0 ? (
        <Nothing
          icon={icon}
          title={`No ${title.toLowerCase()} yet`}
          action={<CreateButton type={type} />}
        >
          {purposes[type]}
        </Nothing>
      ) : isBoard ? (
        <RecordBoard type={type} entities={entities} search={search} />
      ) : isOutline && entities.length > 0 ? (
        <Documents entities={entities} depths={depths} search={search} isFound={find !== ""} />
      ) : entities.length ? (
        <RecordTable
          type={type}
          entities={sorted}
          depths={sorting.by ? undefined : depths}
          search={search}
          sorting={sorting}
        />
      ) : (
        <Nothing icon={SearchXIcon} title="Nothing here">
          Nothing in this list matches what you are looking for.
        </Nothing>
      )}
    </Page>
  );
}

interface DocumentsProps {
  entities: readonly LocalEntity[];
  depths: ReadonlyMap<string, number>;
  search: string;
  /** Whether these are only the ones somebody is looking for. */
  isFound: boolean;
}

/** With only a few documents, those that were edited last are in sight anyway. */
const MIN_FOR_RECENT = 5;

/** What was edited last, and below it everything where it belongs. */
function Documents({ entities, isFound, ...props }: DocumentsProps) {
  // The order by hand is only there when everything is.
  if (isFound) return <DocumentRows documents={entities} search={props.search} isFound />;
  return (
    <>
      {entities.length >= MIN_FOR_RECENT && <RecentDocuments documents={entities} />}
      <DocumentTable entities={entities} {...props} />
    </>
  );
}

interface ListToolbarProps {
  type: EntityType;
  filter: ListFilter;
  isBoard: boolean;
}

function ListToolbar({ type, filter, isBoard }: ListToolbarProps) {
  const views = viewsOf(type);
  const field = fieldOf(type, filterOf(type) ?? "");
  const hasChoice = !isBoard && field?.kind === "choice";
  // On a phone, the search is then in a row of its own.
  const isCrowded = hasChoice && views.length > 0;
  return (
    <Toolbar>
      {views.length > 0 && (
        <Views views={views} current={filter.view} onChange={(view) => setQuery({ view })} />
      )}
      <div className="flex flex-1 items-center justify-end gap-2 max-sm:contents">
        {/* A board shows every step next to the others. */}
        {hasChoice && (
          <NativeSelect
            size="sm"
            aria-label={field.label}
            className={cn(isCrowded && "max-sm:ml-auto")}
            value={filter.only}
            onChange={(event) => setQuery({ only: event.target.value })}
          >
            <NativeSelectOption value="">{field.label}: all</NativeSelectOption>
            {field.options.map((option) => (
              <NativeSelectOption key={option} value={option}>
                {nameOfOption(option)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <InputGroup
          className={cn(
            "h-8 min-w-32 flex-1 sm:w-56 sm:flex-none",
            isCrowded && "max-sm:basis-full",
          )}
        >
          <InputGroupInput
            type="search"
            aria-label="Filter by name"
            placeholder="Filter by name"
            value={filter.find}
            onChange={(event) => setQuery({ find: event.target.value })}
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
      </div>
    </Toolbar>
  );
}
