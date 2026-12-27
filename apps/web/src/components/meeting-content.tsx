import type { LocalEntity } from "@unite/sync";
import { useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBody } from "@/hooks/use-body";
import { useMeetingPart } from "@/hooks/use-meeting-part";
import { onBlockWanted } from "@/lib/blocks";
import { t } from "@/lib/i18n";
import { type MeetingPart, meetingParts, partNames } from "@/lib/meetings";
import { partOfBlock } from "@/lib/text-files";
import { Attendees } from "./attendees";
import { OpenText, type TextProps } from "./body-editor";
import { MeetingOutcome } from "./meeting-outcome";
import { MeetingStep } from "./meeting-step";
import { MeetingRecorder } from "./recording";
import { Transcript } from "./transcript";

interface MeetingContentProps extends TextProps {
  entity: LocalEntity<"meeting">;
}

/** What a meeting is about, what was said, and what came of it. How far it is decides what is in front. */
export function MeetingContent({ entity, ...text }: MeetingContentProps) {
  const { id } = entity;
  const body = useBody("meeting", id);
  const { part, at, asked, open } = useMeetingPart(entity);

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
    <>
      <Attendees meetingId={id} />
      <MeetingRecorder meeting={entity} />
      <Tabs value={part} onValueChange={(next) => open(next as MeetingPart)} className="gap-6">
        <TabsList className="w-full max-w-xl max-sm:*:px-1">
          {meetingParts.map((each) => (
            <TabsTrigger key={each} value={each}>
              {partNames[each]}
            </TabsTrigger>
          ))}
        </TabsList>
        <MeetingStep meeting={entity} part={part} onOpen={open} />
        <TabsContent value={part} className="flex flex-col gap-8 text-base">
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
    </>
  );
}
