import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { SearchIcon, SearchXIcon } from "lucide-react";
import { useMemo } from "react";
import { CreateButton } from "@/components/create-record";
import { DocumentList } from "@/components/document-list";
import { DocumentTable } from "@/components/document-table";
import { FilterField, FilterMenu, SortField } from "@/components/filter-menu";
import { ChoiceFilter } from "@/components/filter-select";
import { ImportHint } from "@/components/import-hint";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { RecentDocuments } from "@/components/recent-documents";
import { RecordBoard } from "@/components/record-board";
import { RecordCards } from "@/components/record-cards";
import { RecordTable } from "@/components/record-table";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { type Sorting, useSorting } from "@/hooks/use-sorting";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { useQuiet, useWeight } from "@/hooks/use-weight";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { sectionOf } from "@/lib/links";
import {
  ALL,
  arrange,
  boardOf,
  filterOf,
  type ListFilter,
  QUIET,
  usualOf,
  viewsOf,
} from "@/lib/lists";
import { type PlaceName, places } from "@/lib/navigation";
import { setQuery, useAddress } from "@/lib/route";
import { searchFor } from "@/lib/search";

/** What belongs into each list, for as long as it is empty. */
const purposes: Partial<Record<EntityType, string>> = {
  project: t("Bring tasks, documents and meetings that belong together into one place."),
  meeting: t("Plan who meets when, and write down together what comes out of it."),
  document: t("Write together, and put documents inside each other."),
  goal: t("What you want to reach, and how everybody can tell that you have."),
  idea: t("What could be built. The one most companies ask for is at the top."),
  feedback: t("What people say about the product, who said it and where."),
  company: t("Everyone you work with, and everything that belongs to them."),
  contact: t("The people behind the companies, or on their own."),
  opportunity: t("What could become a contract, from the first talk to the decision."),
  proposal: t("What you offer and for how much, with a number of its own."),
};

/** What people usually have in Notion. */
const movable = new Set<EntityType>(["project", "meeting", "document", "company", "contact"]);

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
  const everything = useList(type) as readonly LocalEntity[];
  const filter = useListFilter();
  const { view, find } = filter;
  const only = boardOf(type) && !view ? "" : filter.only;
  const today = useToday();
  const all = useQuiet(type, view, everything);
  const weightOf = useWeight(type, view);
  const rows = useMemo(
    () => arrange(type, all, { view, only, find }, today, weightOf),
    [type, all, view, only, find, today, weightOf],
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
  const isNowhere = find !== "" && entities.length === 0;
  const { sorted, sorting } = useSorting(type, entities);
  const isCards = type === "goal" || (type === "project" && !view);
  const isOutline = type === "document" && !view;

  const usual = !only && !find && usualOf(type);
  // Nothing is left out without saying how much.
  const others = usual ? everything.length - entities.length : 0;
  const showOthers = others > 0 && (
    <Button
      variant="ghost"
      size="sm"
      className="self-start"
      onClick={() => setQuery({ only: ALL })}
    >
      {t("Show paused and finished ({n})", { n: others })}
    </Button>
  );
  // Only the names are searched here, and people often remember what something was about, not how it is called.
  const searchEverywhere = find !== "" && (
    <Button variant="outline" className="self-start" onClick={() => searchFor(find)}>
      <SearchIcon data-icon="inline-start" />
      {t("Search for “{text}” in everything", { text: find })}
    </Button>
  );

  return (
    <Page
      title={title}
      layout={isBoard && everything.length > 0 ? "screen" : "wide"}
      actions={<CreateButton type={type} />}
    >
      {everything.length > 0 && (
        <ListToolbar
          type={type}
          filter={filter}
          sorting={sorting}
          isBoard={isBoard}
          isTable={!isBoard && !isOutline && !isCards}
        />
      )}
      {view === QUIET && !find && (
        <p className="text-muted-foreground text-sm">
          {t(
            "Whom nobody met for six weeks, or ever, and with whom nothing is planned. Calls count, too, once they are noted.",
          )}
        </p>
      )}
      {everything.length === 0 ? (
        <Nothing
          icon={icon}
          title={t("{things}: nothing yet", { things: title })}
          action={<CreateButton type={type} />}
        >
          <p>{purposes[type]}</p>
          {movable.has(type) && (
            <p className="mt-2">
              <ImportHint />
            </p>
          )}
        </Nothing>
      ) : isBoard && !isNowhere ? (
        <RecordBoard type={type} entities={entities} search={search} />
      ) : isOutline && entities.length > 0 ? (
        <Documents entities={entities} depths={depths} search={search} isFound={find !== ""} />
      ) : isCards && entities.length > 0 ? (
        <RecordCards entities={sorted} search={search} />
      ) : entities.length ? (
        <RecordTable
          type={type}
          entities={sorted}
          depths={sorting.by ? undefined : depths}
          search={search}
          sorting={sorting}
        />
      ) : (
        <Nothing
          icon={SearchXIcon}
          title={t("Nothing here")}
          action={showOthers || searchEverywhere}
        >
          {find
            ? t("Only the names were searched, not what is inside.")
            : t("Nothing in this list matches what you are looking for.")}
        </Nothing>
      )}
      {entities.length > 0 && (showOthers || searchEverywhere)}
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

/** What somebody wants to have at hand, and everything where it belongs: below it, or beside it where there is room. */
function Documents({ entities, isFound, ...props }: DocumentsProps) {
  // The order by hand is only there when everything is.
  if (isFound) return <DocumentList documents={entities} search={props.search} isFound />;
  return (
    <div className="@container">
      <div className="flex flex-col gap-6 @4xl:flex-row-reverse @4xl:items-start @4xl:gap-10">
        <RecentDocuments documents={entities} />
        <div className="min-w-0 flex-1">
          <DocumentTable entities={entities} {...props} />
        </div>
      </div>
    </div>
  );
}

interface ListToolbarProps {
  type: EntityType;
  filter: ListFilter;
  sorting: Sorting;
  isBoard: boolean;
  isTable: boolean;
}

function ListToolbar({ type, filter, sorting, isBoard, isTable }: ListToolbarProps) {
  const views = viewsOf(type);
  const field = fieldOf(type, filterOf(type) ?? "");
  const hasChoice = !isBoard && field?.kind === "choice";
  return (
    <Toolbar>
      {views.length > 0 && (
        <Views views={views} current={filter.view} onChange={(view) => setQuery({ view })} />
      )}
      <FilterMenu
        count={[hasChoice && filter.only, filter.find].filter(Boolean).length}
        onClear={() => setQuery({ only: "", find: "" })}
      >
        {/* A board shows every step next to the others. */}
        {hasChoice && (
          <ChoiceFilter
            field={field}
            value={filter.only}
            onChange={(only) => setQuery({ only })}
            usual={usualOf(type)?.title}
          />
        )}
        <FilterField label={t("Name")}>
          {(id) => (
            <InputGroup className="h-8 w-56">
              <InputGroupInput
                id={id}
                type="search"
                aria-label={t("Filter by name")}
                placeholder={t("Filter by name")}
                value={filter.find}
                onChange={(event) => setQuery({ find: event.target.value })}
              />
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
            </InputGroup>
          )}
        </FilterField>
        {isTable && <SortField type={type} sorting={sorting} />}
      </FilterMenu>
    </Toolbar>
  );
}
