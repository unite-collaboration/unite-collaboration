import { describeTime } from "@unite/contracts";
import { ArrowRightIcon, AudioLinesIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useLiveTranscript } from "@/hooks/use-live-transcript";
import { useLiveOf, useRecorder } from "@/hooks/use-recorder";
import { t } from "@/lib/i18n";
import type { NamedLine } from "@/lib/live";
import { cn } from "@/lib/utils";
import { LoadModel } from "./recording";

/** What stands there before there are words. */
function useHint(isBehind: boolean) {
  const state = useRecorder();
  if (!state?.skills?.includes("live"))
    return t("The transcript follows when the meeting is over.");
  if (state.model.state !== "ready")
    return t("The transcript follows as soon as the speech model is here.");
  if (state.recording?.phase === "paused") return t("Paused");
  return isBehind ? t("Catching up…") : t("Listening. What is said appears here.");
}

interface LiveTranscriptProps {
  meetingId: string;
  /** Where the transcript goes on that is there already, in seconds. */
  shift: number;
}

/** How it is going stands above, where the recording was. */
export const TranscriptToCome = () => (
  <p className="text-muted-foreground text-sm">{t("The transcript will appear here.")}</p>
);

/** What is being said, a moment later. It makes room for the transcript once the meeting is over. */
export function LiveTranscript({ meetingId, shift }: LiveTranscriptProps) {
  const own = useLiveOf(meetingId);
  const { lines, isBehind } = useLiveTranscript(own?.id);
  const hint = useHint(isBehind);
  const end = useFollowEnd(lines.length + (lines.at(-1)?.text.length ?? 0));
  if (!own) return null;
  if (!own.isRunning && !lines.length) return <TranscriptToCome />;
  return (
    <section aria-label={t("Live transcript")} className="flex flex-col gap-3 text-sm">
      {lines.length > 0 && (
        <p className="text-muted-foreground">
          {own.isRunning
            ? t("A preview. The exact transcript follows at the end.")
            : t("A preview. The exact transcript follows in a moment.")}
        </p>
      )}
      <ol className="flex flex-col">
        {lines.map((line, index) => (
          <Line key={line.key} line={line} before={lines[index - 1]} shift={shift} />
        ))}
      </ol>
      {own.isRunning && (!lines.length || isBehind) && (
        <p role="status" className="flex flex-wrap items-center gap-2 px-2 text-muted-foreground">
          <AudioLinesIcon aria-hidden="true" className="size-4" />
          {hint}
          <LoadModel />
        </p>
      )}
      <div ref={end} className="scroll-mb-[calc(var(--bottom)+5rem)]" />
    </section>
  );
}

function Line({
  line: { at, name, text, isOpen },
  before,
  shift,
}: {
  line: NamedLine;
  before: NamedLine | undefined;
  shift: number;
}) {
  return (
    <li className="grid grid-cols-[4rem_1fr] gap-x-2 rounded-lg px-2 py-1 [contain-intrinsic-size:auto_3rem] [content-visibility:auto]">
      <span className="pt-px text-muted-foreground text-xs leading-5 tabular-nums">
        {describeTime(at + shift)}
      </span>
      <div className="flex min-w-0 flex-col">
        {name && name !== before?.name && <span className="font-medium">{name}</span>}
        <p className={cn("wrap-anywhere leading-5", isOpen && "text-muted-foreground")}>{text}</p>
      </div>
    </li>
  );
}

/** Keeps the end in sight as it grows, but only for whoever is at the end: nobody is torn away from what they read. */
function useFollowEnd(length: number) {
  const end = useRef<HTMLDivElement>(null);
  const isThere = useRef(true);
  useEffect(() => {
    const element = end.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // A new line is scrolled to before this is asked again, so only somebody who scrolls gets away from the end.
        isThere.current = entry?.isIntersecting ?? false;
      },
      { rootMargin: "0px 0px 160px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // `length`: every new word
  useEffect(() => {
    if (length && isThere.current) end.current?.scrollIntoView({ block: "nearest" });
  }, [length]);
  return end;
}

/** The last words, wherever somebody is in the meeting, and the way to all of them. */
export function LiveCaption({ meetingId, onOpen }: { meetingId: string; onOpen: () => void }) {
  const own = useLiveOf(meetingId);
  const { lines, isBehind } = useLiveTranscript(own?.id);
  const hint = useHint(isBehind);
  const last = lines.at(-1);
  return (
    <button
      type="button"
      aria-label={t("Show the live transcript")}
      onClick={onOpen}
      className="lifts flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm outline-none hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <AudioLinesIcon aria-hidden="true" className="size-4 shrink-0 text-tone-blue" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{last?.name || t("Live transcript")}</span>
        {/* The newest words are at the end, so that is what stays in sight. */}
        <span className="flex max-h-10 flex-col justify-end overflow-hidden text-muted-foreground leading-5">
          <span className="wrap-anywhere">{last?.text ?? hint}</span>
        </span>
      </span>
      <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
