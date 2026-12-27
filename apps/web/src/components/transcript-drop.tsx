import { AudioLinesIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { useAddTranscript } from "@/hooks/use-add-transcript";
import { useOwnAgent } from "@/lib/agent";
import { t } from "@/lib/i18n";
import { ChooseFileButton, DropZone } from "./file-drop";
import { Nothing } from "./nothing";

const ACCEPT = ".txt,.vtt,.srt,.md,text/plain,text/vtt";

/** The meeting went on, and there is another text of it. */
export function AddToTranscript({ meetingId }: { meetingId: string }) {
  const { add, problem } = useAddTranscript(meetingId);
  return (
    <>
      <ChooseFileButton
        label={t("Add another part as text")}
        accept={ACCEPT}
        onFile={(file) => void add(file)}
      />
      {problem && (
        <span role="alert" className="text-destructive">
          {problem}
        </span>
      )}
    </>
  );
}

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
            types=".txt, .vtt, .srt"
            accept={ACCEPT}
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
      {t("Add the recording as text. Claude can do it, too.")}
    </Nothing>
  );
}
