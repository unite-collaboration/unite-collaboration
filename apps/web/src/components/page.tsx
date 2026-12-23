import { ChevronLeftIcon, CloudOffIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { Fragment, type ReactNode, useEffect } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import { useSync } from "@/hooks/use-sync";
import { cn } from "@/lib/utils";
import { LinkButton } from "./link-button";
import { NamedPerson } from "./presence";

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
  children: ReactNode;
}

/** The frame of every page: where you are, what you can do, and what it is about. */
export function Page({ title, parents = [], actions, layout = "wide", children }: PageProps) {
  const parent = parents.at(-1);
  useEffect(() => {
    document.title = title ? `${title} – unite` : "unite";
  }, [title]);
  return (
    <div className={cn("flex min-w-0 flex-col", layout === "screen" ? "h-svh" : "flex-1")}>
      <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 bg-background px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-vertical:h-4 data-vertical:self-auto"
        />
        {parent && (
          // Where there is no room for the whole way.
          <LinkButton
            variant="ghost"
            size="icon-sm"
            className="-ml-2 md:hidden"
            aria-label={`Back to ${parent.title}`}
            href={parent.href}
          >
            <ChevronLeftIcon />
          </LinkButton>
        )}
        <Breadcrumb className="min-w-0 flex-1">
          <BreadcrumbList className="flex-nowrap">
            {parents.map((parent) => (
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
              <h1 className="truncate">
                <BreadcrumbPage>{title}</BreadcrumbPage>
              </h1>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Connection />
        <Present />
        {actions}
      </header>
      <Notices />
      <div
        className={cn(
          "flex w-full flex-1 flex-col gap-6 p-4 pt-2",
          layout === "narrow" && "mx-auto max-w-3xl",
          layout === "screen" && "min-h-0",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Says something only when something is different from usual. */
function Connection() {
  const { status, pendingCount } = useSync();
  const isOffline = status !== "online";
  return (
    <div role="status">
      {(isOffline || pendingCount > 0) && (
        <Badge variant="outline">
          {isOffline ? <CloudOffIcon /> : <RefreshCwIcon />}
          <span className="max-sm:sr-only">
            {isOffline && "Offline"}
            {isOffline && pendingCount > 0 && ", "}
            {pendingCount > 0 && `${pendingCount} to sync`}
          </span>
        </Badge>
      )}
    </div>
  );
}

const MAX_FACES = 4;

/** Who else is in the workspace right now. */
function Present() {
  const { presence, actors } = useSync();
  const present = actors.filter(({ id }) => presence.some(({ actorId }) => actorId === id));
  if (!present.length) return null;
  return (
    <AvatarGroup role="group" aria-label="Here right now" className="hidden sm:flex">
      {present.slice(0, MAX_FACES).map((actor) => (
        <NamedPerson key={actor.id} actor={actor} note=" is here" />
      ))}
      {present.length > MAX_FACES && (
        <AvatarGroupCount>+{present.length - MAX_FACES}</AvatarGroupCount>
      )}
    </AvatarGroup>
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
            {loading.interrupted ? "Not everything is here yet" : "Loading everything anew"}
          </AlertTitle>
          <AlertDescription>
            {loading.interrupted
              ? "Loading continues as soon as there is a connection."
              : "Some things may be missing for a moment."}
          </AlertDescription>
        </Alert>
      )}
      {uploadProblem && (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>Files cannot be uploaded at the moment</AlertTitle>
          <AlertDescription>They stay on this device. {uploadProblem}</AlertDescription>
        </Alert>
      )}
      {rejected.map(({ mutation, reason }) => (
        <Alert key={mutation.id} variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>A change could not be saved: {reason}</AlertTitle>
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
              Dismiss
            </Button>
          </AlertAction>
        </Alert>
      ))}
    </div>
  );
}
