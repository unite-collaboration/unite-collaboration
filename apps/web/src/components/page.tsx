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
import { useSync } from "@/hooks/use-sync";
import { t, translate } from "@/lib/i18n";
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
  bar?: { title: string; content: ReactNode };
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
  const parent = parents.at(-1);
  useEffect(() => {
    document.title = title ? `${title} – unite` : "unite";
  }, [title]);
  return (
    <RecordMenuArea
      className={cn("flex min-w-0 flex-1 flex-col lg:flex-row", bar && "md:flex-row")}
    >
      {bar && (
        <div className="hidden w-72 shrink-0 border-r md:block">
          <div className="sticky top-0 flex h-svh flex-col">
            <div data-bar="" className="app-drag flex h-16 shrink-0 items-center gap-2 px-4">
              <FoldSidebar />
              <h2 className="truncate text-sm">{bar.title}</h2>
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
          className="app-drag sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 bg-background px-4"
        >
          <div className={cn("flex items-center gap-2", bar && "md:hidden")}>
            <FoldSidebar />
          </div>
          {parent && (
            // Where there is no room for the whole way.
            <LinkButton
              variant="ghost"
              size="icon-sm"
              className="-ml-2 md:hidden"
              aria-label={t("Back to {title}", { title: parent.title })}
              href={parent.href}
            >
              <ChevronLeftIcon />
            </LinkButton>
          )}
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap">
              {(bar ? [] : parents).map((parent) => (
                <Fragment key={parent.href}>
                  <BreadcrumbItem className="hidden min-w-0 md:block">
                    <BreadcrumbLink href={parent.href} className="block truncate">
                      {parent.title}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                </Fragment>
              ))}
              <BreadcrumbItem className="min-w-0">
                <h1 className={cn("truncate", bar?.title === title && "md:sr-only")}>
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                </h1>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <SavingState entity={entity} />
          <Present recordId={meetingPoint} />
          {actions}
        </header>
        <Notices />
        <div
          className={cn(
            "flex w-full flex-1 flex-col gap-6 p-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]",
            layout === "narrow" && "mx-auto max-w-3xl",
            layout === "screen" && "min-h-0",
          )}
        >
          {children}
        </div>
      </div>
      {panel && (
        // The line goes from the top to the bottom, however long either side is.
        <div className="w-full shrink-0 border-t lg:w-[26rem] lg:border-t-0 lg:border-l">
          <div className="p-4 lg:sticky lg:top-0 lg:h-svh lg:overflow-y-auto lg:overflow-x-hidden">
            {panel}
          </div>
        </div>
      )}
      {foot && <div className="sticky bottom-0 z-10 mt-auto lg:hidden">{foot}</div>}
    </RecordMenuArea>
  );
}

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
      <Circles present={people} size="default" max={3} className="max-sm:*:nth-[n+2]:hidden" />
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
