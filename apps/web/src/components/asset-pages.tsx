import type { AssetProblem } from "@unite/contracts";
import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { type ConfigNode, describeProblem, nameOfPlace, type Path } from "@/lib/assets";
import { n, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Panel, PanelContent, PanelHeader, PanelTitle } from "./panel";
import { Sideways } from "./sideways";

interface PagesProps {
  pages: readonly string[] | undefined;
  /** Whether newer ones are on their way. */
  isOld?: boolean;
  /** What somebody wants to change who chooses a page, if anything. */
  onChoose?: ((index: number) => void) | undefined;
  /** Next to each other as well where there is room below each other, for what is only an example. */
  isRow?: boolean;
  title: string;
}

const srcOf = (page: string) => `data:image/webp;base64,${page}`;

/**
 * The pages of a PDF. Below each other where there is room beside them, and otherwise in one line, so that whatever comes below is
 * not far away. A tap on one of these shows it large.
 */
export function AssetPages({ pages, isOld, onChoose, isRow, title }: PagesProps) {
  const [open, setOpen] = useState<number>();
  if (!pages) return <Skeleton className="aspect-[4/3] w-full rounded-xl" />;
  return (
    <div
      aria-busy={isOld}
      className={cn("transition-opacity duration-300", isOld && "opacity-60 delay-500")}
    >
      <div className={isRow ? "" : "lg:hidden"}>
        <Sideways>
          <ol className="flex w-max gap-3 p-0.5">
            {pages.map((page, index) => (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => setOpen(index)}
                  className="lifts block rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <PagePicture page={page} index={index} className="max-h-52 max-w-[80vw]" />
                </button>
              </li>
            ))}
          </ol>
        </Sideways>
        <Panel open={open !== undefined} onOpenChange={(next) => !next && setOpen(undefined)}>
          <PanelContent className="data-[side=right]:sm:max-w-3xl" isTall>
            <PanelHeader>
              <PanelTitle className="truncate pr-10">{title}</PanelTitle>
            </PanelHeader>
            <PageStack pages={pages} start={open ?? 0} />
          </PanelContent>
        </Panel>
      </div>
      {!isRow && (
        <ol className="flex flex-col gap-5 max-lg:hidden">
          {pages.map((page, index) => (
            <li key={index} data-page={index} className="scroll-mt-20 scroll-mb-6">
              {onChoose ? (
                <button
                  type="button"
                  aria-label={t("Change page {n}", { n: index + 1 })}
                  onClick={() => onChoose(index)}
                  className="lifts block w-full rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <PagePicture page={page} index={index} className="w-full" />
                </button>
              ) : (
                <PagePicture page={page} index={index} className="w-full" />
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const PagePicture = ({
  page,
  index,
  className,
}: {
  page: string;
  index: number;
  className: string;
}) => (
  <img
    src={srcOf(page)}
    alt={t("Page {n}", { n: index + 1 })}
    className={cn("rounded-lg bg-white shadow-sm ring-1 ring-foreground/10", className)}
  />
);

/** Brings a page into sight where the pages are beside what is on them. Elsewhere, somebody would lose what they write. */
export const showPage = (index: number) =>
  document
    .querySelector(`[data-page="${index}"]`)
    ?.scrollIntoView({ block: "nearest", behavior: "smooth" });

/** All of them, as large as there is room, from one of them on. */
export function PageStack({ pages, start = 0 }: { pages: readonly string[]; start?: number }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-muted/60 p-4 sm:p-6">
      {pages.map((page, index) => (
        <div
          key={index}
          ref={(element) => {
            if (index === start && start > 0) element?.scrollIntoView({ block: "start" });
          }}
          className="scroll-mt-4"
        >
          <PagePicture page={page} index={index} className="w-full" />
        </div>
      ))}
    </div>
  );
}

interface ProblemsProps {
  problems: readonly AssetProblem[];
  schema: ConfigNode | undefined;
  config: Parameters<typeof nameOfPlace>[2];
  onChoose?: (path: Path) => void;
}

const SHOWN = 4;

/** What has to be put right before it is a PDF, each with the way to its field. */
export function Problems({ problems, schema, config, onChoose }: ProblemsProps) {
  const [isAll, setIsAll] = useState(false);
  if (!problems.length) return null;
  const shown = isAll ? problems : problems.slice(0, SHOWN);
  return (
    <Alert>
      <TriangleAlertIcon className="text-tone-amber!" />
      <AlertTitle>
        {n(problems.length, "{n} thing to put right", "{n} things to put right")}
      </AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-1">
          {shown.map((problem) => {
            const place = schema && nameOfPlace(schema, problem.path, config);
            const text = describeProblem(problem);
            return (
              <li key={JSON.stringify([problem.path, problem.code, text])}>
                {place && onChoose ? (
                  <button
                    type="button"
                    onClick={() => onChoose(problem.path)}
                    className="rounded-sm text-left outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11"
                  >
                    <span className="font-medium text-foreground">{place}:</span> {text}
                  </button>
                ) : (
                  <span>{text}</span>
                )}
              </li>
            );
          })}
        </ul>
        {problems.length > shown.length && (
          <Button variant="ghost" size="sm" className="mt-1 -ml-2" onClick={() => setIsAll(true)}>
            {t("Show more ({n})", { n: problems.length - shown.length })}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
