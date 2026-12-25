import { stepOfMeeting } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { useNow } from "@/hooks/use-today";
import { lookOf } from "@/lib/choices";
import { t } from "@/lib/i18n";
import type { MeetingPart } from "@/lib/meetings";
import { Note } from "./note";

interface MeetingStepProps {
  meeting: LocalEntity<"meeting">;
  part: MeetingPart;
  onOpen: (part: MeetingPart) => void;
}

/** What is left to do once a meeting is over. It does not press anybody: not every meeting has to lead to something. */
export function MeetingStep({ meeting, part, onOpen }: MeetingStepProps) {
  const change = useChange();
  if (stepOfMeeting(meeting.data, useNow()) !== "held") return null;
  const { tone, icon } = lookOf("status", "held");
  if (!icon) return null;
  const isThere = part === "result";
  return (
    <Note
      icon={icon}
      tone={tone}
      action={
        isThere ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void change(meeting, { status: "debriefed" })}
          >
            {t("Everything is written down")}
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => onOpen("result")}>
            {t("Make tasks from the notes")}
          </Button>
        )
      }
    >
      {isThere
        ? t("Write down what was decided, and add the tasks that came of it.")
        : t("This meeting is over. What is to be done now?")}
    </Note>
  );
}
