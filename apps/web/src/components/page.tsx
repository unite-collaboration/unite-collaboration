import type { LocalEntity } from "@unite/sync";
import { ChevronLeftIcon, CloudOffIcon, TriangleAlertIcon } from "lucide-react";
import { Fragment, type ReactNode, useEffect } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { useLoading } from "@/hooks/use-loading";
import { usePeopleHere } from "@/hooks/use-presence";
import { useIsBelowHeader, useIsScrolled } from "@/hooks/use-scrolled";
import { useSync } from "@/hooks/use-sync";
import { t, translate } from "@/lib/i18n";
import { isTab, places, tabOf } from "@/lib/navigation";
import { goBack, useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";
import { LinkButton } from "./link-button";
import { Circles } from "./presence";
import { RecordMenuArea } from "./record-menu";
import { SavingState } from "./saving-state";

export interface Crumb {
  title: string;
  href: string;
}

interface PageProps {
  title: string;
  /** The way here, from the place in the sidebar on. */
  parents?: Crumb[];
  /** Always at the top right. The most important one comes last. */
  actions?: ReactNode;
  /** `narrow` for what is read from top to bottom, `screen` for what scrolls by itself. */
  layout?: "wide" | "narrow" | "screen";
  /**
   * Between the sidebar and the page, for what there is to choose from. Not on a phone. Its title is that of the
   * place, so the page beside it only says what was chosen.
   */
  bar?: { title: string; content: ReactNode; action?: ReactNode };
  /** On the right, for what is worth knowing about it. */
  panel?: ReactNode;
  /** At the bottom of the screen, wherever somebody is on the page. Only where the panel is below. */
  foot?: ReactNode;
  /** The record it is about, if it is about one. */
  entity?: LocalEntity;
  /** Something else people can be at together, such as a conversation. */
  meetingPoint?: string | undefined;
  children: ReactNode;
}

/** The frame of every page: where you are, what you can do, and what it is about. */
export function Page(props: PageProps) {
  const {
    title,
    parents = [],
    actions,
    layout = "wide",
    bar,
    panel,
    foot,
    entity,
    children,
  } = props;
  const meetingPoint = entity?.id ?? props.meetingPoint;
  const { section, id } = useAddress();
  const isTop = isTab(section) && !id && !parents.length;
  // On a phone, where the sidebar would be.
  const above = tabOf(section);
  const isScrolled = useIsScrolled();
  const isBelowHeader = useIsBelowHeader();
  const parent = isTop
    ? undefined
    : (parents.at(-1) ?? { title: places[above].title, href: `/${above}` });
  useEffect(() => {
    document.title = title ? `${title} – unite` : "unite";
  }, [title]);
  return (
    <RecordMenuArea
      className={cn("flex min-w-0 flex-1 flex-col lg:flex-row", bar && "md:flex-row")}
    >
      {bar && (
        <div className="hidden w-72 shrink-0 border-r md:block">
          <div className="sticky top-0 flex h-svh flex-col pt-(--top)">
            <div data-bar="" className="app-drag flex h-16 shrink-0 items-center gap-2 px-4">
              <FoldSidebar />
              <h2 className="min-w-0 flex-1 truncate text-sm">{bar.title}</h2>
              {bar.action}
            </div>
            {bar.content}
          </div>
        </div>
      )}
      <div
        className={cn(
          "flex min-w-0 flex-col lg:flex-1",
          bar && "md:flex-1",
          layout === "screen" && "h-svh",
        )}
      >
        <header
          data-beside={bar && ""}
          data-scrolled={isBelowHeader ? "" : undefined}
          className="app-drag @container/header sticky top-0 z-10 flex h-[calc(var(--header)+var(--top))] shrink-0 items-center gap-2 px-4 pt-(--top) md:bg-background"
        >
          <div className={cn("hidden items-center gap-2", !bar && "md:flex")}>
            <FoldSidebar />
          </div>
          {parent && (
            // Where there is no room for the whole way.
            <LinkButton
              variant="ghost"
              size="icon"
              className="glass md:hidden"
              aria-label={t("Back to {title}", { title: parent.title })}
              href={parent.href}
              onClick={(event) => {
                // Not always the list: many open a task where they start the day.
                if (goBack()) event.preventDefault();
              }}
            >
              <ChevronLeftIcon />
            </LinkButton>
          )}
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap">
              {(bar ? [] : parents).map((parent) => (
                <Fragment key={parent.href}>
                  {/* The way back stays readable. Only a long title gets shorter. */}
                  <BreadcrumbItem className="hidden max-w-48 shrink-0 md:block">
                    <BreadcrumbLink href={parent.href} className="relative block truncate">
                      {parent.title}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                </Fragment>
              ))}
              <BreadcrumbItem className="min-w-0">
                <h1
                  className={cn(
                    "truncate transition-opacity",
                    bar?.title === title && "md:sr-only",
                    // It is right below, as long as nobody has scrolled.
                    entity && !isScrolled && "max-md:opacity-0",
                  )}
                >
                  <BreadcrumbPage
                    className={cn(
                      "transition-[font-size] max-md:font-semibold max-md:text-base",
                      isTop &&
                        !isScrolled &&
                        "max-md:text-[min(1.875rem,9vw)] max-md:tracking-tight",
                    )}
                  >
                    {title}
                  </BreadcrumbPage>
                </h1>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <SavingState entity={entity} />
          <Present recordId={meetingPoint} />
          {actions && (
            <div
              className={cn(
                "flex shrink-0 items-center gap-2",
                entity && "max-md:glass max-md:rounded-full max-md:p-0.5 max-md:empty:hidden",
              )}
            >
              {actions}
            </div>
          )}
        </header>
        <Notices />
        <div
          data-slot="page-content"
          className={cn(
            "flex w-full flex-1 flex-col gap-6 p-4 pt-2 pb-[max(1rem,var(--bottom))]",
            layout === "narrow" && "mx-auto max-w-3xl",
            layout === "screen" && "min-h-0",
            // What is below keeps clear of the tabs.
            panel && "max-lg:pb-4",
          )}
        >
          {entity && <WayHere parents={parents} />}
          {children}
        </div>
      </div>
      {panel && (
        // The line goes from the top to the bottom, however long either side is.
        <div className="w-full shrink-0 border-t lg:w-88 lg:border-t-0 lg:border-l xl:w-[26rem]">
          <div
            className={cn(
              "p-4 lg:sticky lg:top-0 lg:h-svh lg:overflow-y-auto lg:pt-[max(1rem,var(--top))] lg:overflow-x-hidden",
              // Otherwise the foot keeps clear of the tabs.
              !foot && "max-lg:pb-[calc(var(--bottom)+1rem)]",
            )}
          >
            {panel}
          </div>
        </div>
      )}
      {foot && (
        <div data-slot="page-foot" className="sticky bottom-0 z-10 mt-auto lg:hidden">
          {foot}
        </div>
      )}
    </RecordMenuArea>
  );
}

/**
 * On a phone, above the title of a record: what it is, and what it is inside of. The bar above has no room for it. Of many
 * documents around it, only the closest is named, so that it stays one line.
 */
function WayHere({ parents: [list, ...around] }: { parents: Crumb[] }) {
  const closest = around.at(-1);
  if (!list) return null;
  return (
    <Breadcrumb className="-mt-2 -mb-6 md:hidden">
      <BreadcrumbList className="flex-nowrap gap-1 text-xs">
        <WayPart {...list} className="shrink-0" />
        {around.length > 1 && (
          <>
            <BreadcrumbSeparator className="mt-4" />
            <li aria-hidden="true" className="mt-4">
              …
            </li>
          </>
        )}
        {closest && (
          <>
            <BreadcrumbSeparator className="mt-4" />
            <WayPart {...closest} className="min-w-0" />
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Small, and still large enough for a finger. */
const WayPart = ({ title, href, className }: Crumb & { className: string }) => (
  <BreadcrumbItem className={className}>
    <BreadcrumbLink href={href} className="relative flex h-11 items-center pt-4">
      <span className="truncate">{title}</span>
    </BreadcrumbLink>
  </BreadcrumbItem>
);

/** Always at the very left, next to what it folds away. */
const FoldSidebar = () => (
  <>
    <SidebarTrigger className="-ml-1" />
    <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-auto" />
  </>
);

/** Who else has the same page open right now. The sidebar says where everybody else is. */
function Present({ recordId }: { recordId: string | undefined }) {
  const people = usePeopleHere(recordId);
  return (
    <section aria-label={t("Here right now")} className="flex shrink-0 empty:hidden">
      <Circles
        present={people}
        size="default"
        max={3}
        canFollow
        className="max-sm:*:nth-[n+2]:hidden"
      />
    </section>
  );
}

/** Work must never disappear silently, so refused changes stay here until dismissed. */
function Notices() {
  const client = useSync();
  const { loading } = useLoading();
  const { rejected, uploadProblem } = client;
  if (!loading && !uploadProblem && !rejected.length) return null;
  return (
    <div className="flex flex-col gap-2 px-4 pb-2">
      {loading && (
        <Alert role="status">
          {loading.interrupted ? <CloudOffIcon /> : <Spinner aria-hidden="true" />}
          <AlertTitle>
            {loading.interrupted ? t("Not everything is here yet") : t("Loading everything anew")}
          </AlertTitle>
          <AlertDescription>
            {loading.interrupted
              ? t("Loading continues as soon as there is a connection.")
              : t("Some things may be missing for a moment.")}
          </AlertDescription>
        </Alert>
      )}
      {uploadProblem && (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>{t("Files cannot be uploaded at the moment")}</AlertTitle>
          <AlertDescription>
            {t("They stay on this device.")} {translate(uploadProblem)}
          </AlertDescription>
        </Alert>
      )}
      {rejected.map(({ mutation, reason }) => (
        <Alert key={mutation.id} variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>
            {t("A change could not be saved: {reason}", { reason: translate(reason) })}
          </AlertTitle>
          {"data" in mutation && (
            <AlertDescription className="line-clamp-3">
              {Object.values(mutation.data).join(", ")}
            </AlertDescription>
          )}
          <AlertAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void client.dismissRejected(mutation.id)}
            >
              {t("Dismiss")}
            </Button>
          </AlertAction>
        </Alert>
      ))}
    </div>
  );
}
