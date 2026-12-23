import { CheckIcon, ChevronDownIcon, TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";
import { badgeTones } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type StepState = "todo" | "busy" | "done" | "failed";

interface SetupStepProps {
  number: number;
  title: string;
  /** In one line, how it is. */
  summary: ReactNode;
  state: StepState;
  /** The one to do now. It is open, and closes by itself when it is done. */
  isCurrent: boolean;
  children: ReactNode;
}

/** One of several things to do in order. What is done is a green check and takes no more room than that. */
export function SetupStep({ isCurrent, ...props }: SetupStepProps) {
  return <Step key={String(isCurrent)} isCurrent={isCurrent} {...props} />;
}

function Step({ number, title, summary, state, isCurrent, children }: SetupStepProps) {
  const [isOpen, setOpen] = useState(isCurrent);
  return (
    <Collapsible open={isOpen} onOpenChange={setOpen} render={<li />} className="py-1">
      <CollapsibleTrigger className="flex w-full items-center gap-4 rounded-2xl py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <StepMark number={number} state={state} isCurrent={isCurrent} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium text-sm">{title}</span>
          <span
            className={cn(
              "text-sm",
              state === "failed" ? "text-tone-red" : "text-muted-foreground",
            )}
          >
            {summary}
          </span>
        </span>
        <ChevronDownIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            isOpen && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col items-start gap-5 pt-1 pb-5 sm:pl-12">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function StepMark({
  number,
  state,
  isCurrent,
}: Pick<SetupStepProps, "number" | "state" | "isCurrent">) {
  const frame = "flex size-8 shrink-0 items-center justify-center rounded-full font-medium text-sm";
  if (state === "done") {
    return (
      <span className={cn(frame, "bg-tone-green text-background")}>
        <CheckIcon className="size-5" strokeWidth={3} aria-label={t("Done")} />
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span className={cn(frame, badgeTones.red)}>
        <TriangleAlertIcon className="size-4" aria-label={t("Does not work")} />
      </span>
    );
  }
  if (state === "busy") {
    return (
      <span className={cn(frame, badgeTones.blue)}>
        <Spinner />
      </span>
    );
  }
  return (
    <span
      className={cn(
        frame,
        isCurrent ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      {number}
    </span>
  );
}
