import type { LocalEntity } from "@unite/sync";
import { AudioLinesIcon, TriangleAlertIcon } from "lucide-react";
import { type DragEvent, type ReactNode, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { useAddTranscript, useTakesSound } from "@/hooks/use-add-transcript";
import { useRecorder } from "@/hooks/use-recorder";
import { useOwnAgent } from "@/lib/agent";
import { isSound, mayHoldSound } from "@/lib/bring";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ChooseFileButton, DropZone } from "./file-drop";
import { Nothing } from "./nothing";
import { StartRecording } from "./recording";

type Meeting = LocalEntity<"meeting">;

const TEXTS = ".txt,.vtt,.srt,.md,text/plain,text/vtt";
const SOUNDS = "audio/*,video/*";
const ALL = `${SOUNDS},${TEXTS}`;

const titled = ({ id, data }: Meeting) => ({ id, title: data.title });

/** The meeting went on, and there is a recording or another text of it. */
export function AddToTranscript({ meeting }: { meeting: Meeting }) {
  const { add, problem } = useAddTranscript(titled(meeting));
  const takesSound = useTakesSound();
  return (
    <>
      <ChooseFileButton
        label={takesSound ? t("Add a recording or a text") : t("Add another part as text")}
        accept={takesSound ? ALL : TEXTS}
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

/** For as long as there is no transcript: every way to one. */
export function TranscriptDrop({ meeting }: { meeting: Meeting }) {
  const { add, problem } = useAddTranscript(titled(meeting));
  const recorder = useRecorder();
  const takesSound = useTakesSound();
  const ownAgent = useOwnAgent();
  return (
    <Nothing
      icon={AudioLinesIcon}
      title={t("No transcript yet")}
      action={
        <>
          {recorder && !recorder.recording && !recorder.isBusy && (
            <StartRecording meeting={meeting} />
          )}
          <DropZone
            label={
              takesSound ? t("Drop a recording or a text here") : t("Drop the transcript here")
            }
            types={takesSound ? t("audio, video, .txt, .vtt, .srt") : ".txt, .vtt, .srt"}
            accept={takesSound ? ALL : TEXTS}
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
          {!recorder && !ownAgent && (
            <a href="/settings/agent" className="underline underline-offset-4">
              {t("Your agent can add it, too")}
            </a>
          )}
        </>
      }
    >
      {recorder
        ? t("While you record, what is said appears here.")
        : t("The app for Mac, iPhone and iPad records and writes along. Here, you can add a text.")}
    </Nothing>
  );
}

const holdsFiles = ({ types }: DataTransfer) => types.includes("Files");

/**
 * A recording can be dropped anywhere on its meeting, also on a text, and becomes the transcript. Every other file goes to
 * where it was dropped.
 */
export function SoundDrop({ meeting, children }: { meeting: Meeting; children: ReactNode }) {
  const { add } = useAddTranscript(titled(meeting));
  const takesSound = useTakesSound();
  const [isOver, setIsOver] = useState(false);
  return (
    <section
      aria-label={t("Meeting")}
      className={cn(
        "flex min-w-0 flex-col gap-8 rounded-2xl",
        isOver && "outline-2 outline-ring outline-dashed outline-offset-8",
      )}
      onDragOverCapture={(event: DragEvent) => {
        if (!takesSound || !mayHoldSound(event.dataTransfer)) return;
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={({ currentTarget, relatedTarget }: DragEvent) => {
        if (!currentTarget.contains(relatedTarget as Node | null)) setIsOver(false);
      }}
      onDropCapture={(event: DragEvent) => {
        setIsOver(false);
        const file = takesSound && [...event.dataTransfer.files].find(isSound);
        if (!file) return;
        event.preventDefault();
        event.stopPropagation();
        void add(file);
      }}
      onDrop={(event: DragEvent) => {
        // Nobody wanted it, and the page would open it instead.
        if (takesSound && holdsFiles(event.dataTransfer)) event.preventDefault();
      }}
    >
      {children}
    </section>
  );
}
