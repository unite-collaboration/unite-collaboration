import type { LocalEntity } from "@unite/sync";
import { useEffect, useRef } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBody } from "@/hooks/use-body";
import { useMeetingPart } from "@/hooks/use-meeting-part";
import { useLiveOf } from "@/hooks/use-recorder";
import { onBlockWanted } from "@/lib/blocks";
import { t } from "@/lib/i18n";
import { type MeetingPart, meetingParts, partNames } from "@/lib/meetings";
import { partOfBlock } from "@/lib/text-files";
import { Attendees } from "./attendees";
import { OpenText, type TextProps } from "./body-editor";
import { MeetingOutcome } from "./meeting-outcome";
import { MeetingStep } from "./meeting-step";
import { MeetingRecorder } from "./recording";
import { Sideways } from "./sideways";
import { Transcript } from "./transcript";
import { SoundDrop } from "./transcript-drop";

interface MeetingContentProps extends TextProps {
  entity: LocalEntity<"meeting">;
}

/** What a meeting is about, what was said, and what came of it. How far it is decides what is in front. */
export function MeetingContent({ entity, ...text }: MeetingContentProps) {
  const { id } = entity;
  const body = useBody("meeting", id);
  const { part, at, asked, open } = useMeetingPart(entity);
  const live = useLiveOf(id);
  const tabs = useRef<HTMLDivElement>(null);

  // The last tab may not fit on a small phone. Only sideways: the page itself stays where it is.
  useEffect(() => {
    const row = tabs.current;
    const tab = row?.querySelectorAll<HTMLElement>('[role="tab"]')[meetingParts.indexOf(part)];
    if (!row || !tab) return;
    const [outer, inner] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (inner.right > outer.right) row.scrollLeft += inner.right - outer.right + 4;
    else if (inner.left < outer.left) row.scrollLeft -= outer.left - inner.left + 4;
  }, [part]);

  useEffect(() => {
    if (!body) return;
    return onBlockWanted((blockId) => {
      const found = partOfBlock(body.doc, blockId);
      if (!found || found === part) return false;
      open(found);
      return true;
    });
  });

  return (
    <SoundDrop meeting={entity}>
      <Attendees meetingId={id} />
      <MeetingRecorder meeting={entity} part={part} onOpen={open} />
      <Tabs value={part} onValueChange={(next) => open(next as MeetingPart)} className="gap-6">
        <Sideways ref={tabs}>
          <TabsList className="w-full min-w-fit max-w-xl max-sm:*:px-1">
            {meetingParts.map((each) => (
              <TabsTrigger key={each} value={each}>
                {partNames[each]}
                {each === "transcript" && live && (
                  <span
                    role="img"
                    aria-label={
                      live.isRunning ? t("Recording") : t("The transcript is being written…")
                    }
                    className="absolute top-0.5 right-1 size-1.5 sm:top-1.5 sm:right-1.5 rounded-full bg-tone-blue"
                  />
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Sideways>
        <MeetingStep meeting={entity} part={part} onOpen={open} />
        {/* One of its own for the transcript: on iOS, a panel that gets other content sometimes stays empty for screen readers. */}
        <TabsContent
          key={part === "transcript" ? "transcript" : "texts"}
          value={part}
          className="flex flex-col gap-8 text-base"
        >
          {part === "transcript" ? (
            <Transcript meeting={entity} at={at} asked={asked} />
          ) : (
            <>
              {body && (
                <section aria-label={partNames[part]} className="min-h-24">
                  <OpenText
                    body={body}
                    part={part}
                    entity={entity as LocalEntity}
                    onTime={(seconds) => open("transcript", seconds)}
                    {...text}
                  />
                </section>
              )}
              {part === "result" && <MeetingOutcome meeting={entity} />}
            </>
          )}
        </TabsContent>
      </Tabs>
      <p className="sr-only">{t("A time such as [16:45] in the text leads to the transcript.")}</p>
    </SoundDrop>
  );
}
