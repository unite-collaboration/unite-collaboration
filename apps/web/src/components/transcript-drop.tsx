import { AudioLinesIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { useAddTranscript } from "@/hooks/use-add-transcript";
import { useOwnAgent } from "@/lib/agent";
import { t } from "@/lib/i18n";
import { DropZone } from "./file-drop";
import { Nothing } from "./nothing";

/** For as long as there is no transcript: the two ways to one. */
export function TranscriptDrop({ meetingId }: { meetingId: string }) {
  const { add, problem } = useAddTranscript(meetingId);
  const ownAgent = useOwnAgent();
  return (
    <Nothing
      icon={AudioLinesIcon}
      title={t("No transcript yet")}
      action={
        <>
          <DropZone
            label={t("Drop the transcript here")}
            hint={t("or click to choose it: .txt, .vtt or .srt")}
            accept=".txt,.vtt,.srt,.md,text/plain,text/vtt"
            isSingle
            onFiles={([file]) => {
              if (file) void add(file);
            }}
          />
          {problem && (
            <Alert variant="destructive">
              <TriangleAlertIcon />
              <AlertTitle>{problem}</AlertTitle>
            </Alert>
          )}
          {!ownAgent && (
            <a href="/settings/claude" className="underline underline-offset-4">
              {t("Set up your Claude")}
            </a>
          )}
        </>
      }
    >
      {t("Whatever recorded the meeting can usually save it as text. Claude can add it, too.")}
    </Nothing>
  );
}
