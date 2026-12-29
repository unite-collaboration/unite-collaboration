import { describeTime } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  AudioLinesIcon,
  LoaderIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  SquareIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAddTranscript, useBringing, useTakesSound } from "@/hooks/use-add-transcript";
import { useFollowing } from "@/hooks/use-following";
import {
  pauseRecording,
  resumeRecording,
  stopRecording,
  useRecordedSeconds,
  useRecorder,
} from "@/hooks/use-recorder";
import { useStartRecording } from "@/hooks/use-recording";
import { useEntity } from "@/hooks/use-sync";
import { useHasTranscript } from "@/hooks/use-transcript";
import { type Bringing, dismissBringing } from "@/lib/bring";
import { t } from "@/lib/i18n";
import type { MeetingPart } from "@/lib/meetings";
import { askRecorder, type RecorderProblem } from "@/lib/recorder";
import { useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";
import { ChooseFileButton } from "./file-drop";
import { LiveCaption } from "./live-transcript";
import { Note } from "./note";

const problems: Record<RecorderProblem, string> = {
  notAllowed: t("unite may not use the microphone."),
  noMicrophone: t("There is no microphone."),
  full: t("There is not enough space on this device."),
  notUnderstood: t("The recording could not be turned into a transcript."),
  unreadable: t("unite cannot read this file."),
  busy: t("Another meeting is being recorded."),
  failed: t("That did not work."),
};

interface MeetingRecorderProps {
  meeting: LocalEntity<"meeting">;
  part: MeetingPart;
  onOpen: (part: MeetingPart) => void;
}

/** In a meeting: starts a recording, shows how it is going, and what becomes of it. Only in the app. */
export function MeetingRecorder({ meeting, part, onOpen }: MeetingRecorderProps) {
  const state = useRecorder();
  const start = useStartRecording();
  const { add } = useAddTranscript(titled(meeting));
  const takesSound = useTakesSound();
  const bringing = useBringing(meeting.id);
  const hasTranscript = useHasTranscript(meeting.id);
  if (!state) return null;
  const { recording, waiting, problem } = state;
  if (recording?.meetingId === meeting.id) {
    return (
      <div className="flex flex-col gap-3">
        <Running />
        <RecognizeSwitch meetingId={meeting.id} />
        {part !== "transcript" && (
          <LiveCaption meetingId={meeting.id} onOpen={() => onOpen("transcript")} />
        )}
      </div>
    );
  }
  const own = waiting.filter(({ meetingId }) => meetingId === meeting.id);
  // Many meetings go on hours later. Only once everything is written down, that is not offered here any longer.
  const isMore = hasTranscript || own.length > 0;
  const isOver = meeting.data.status === "debriefed";
  // An empty transcript offers it by itself, with room to say more about it.
  const isThere = part === "transcript" && !hasTranscript;
  const canStart = !isOver && !recording && !state.isBusy && !bringing && !isThere;
  const shown = problem !== "notUnderstood" && problem;
  if (!canStart && !own.length && !bringing && !shown) return null;
  return (
    <div className="flex flex-col gap-3">
      {shown && <Problem problem={shown} />}
      {bringing && <BringingNote meetingId={meeting.id} {...bringing} />}
      {own.map((each) => (
        <Waiting key={each.id} {...each} />
      ))}
      {canStart && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {isMore ? (
            <>
              <Button variant="outline" onClick={() => void start(titled(meeting))}>
                <MicIcon data-icon="inline-start" />
                {t("Record more")}
              </Button>
              <span className="text-muted-foreground text-sm">
                {t("Continues the transcript.")}
              </span>
            </>
          ) : (
            <>
              <StartRecording meeting={meeting} />
              {takesSound && (
                <ChooseFileButton
                  isNamed
                  label={t("Add a recording")}
                  accept="audio/*,video/*"
                  onFile={(file) => void add(file)}
                />
              )}
              <span className="basis-full text-muted-foreground text-sm">
                {t("Only if everybody agrees. The sound stays on this device.")}
              </span>
              <RecognizeSwitch meetingId={meeting.id} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Somebody may not want it, only in this meeting. */
function RecognizeSwitch({ meetingId }: { meetingId: string }) {
  const { isRecognizing, quiet } = useRecorder() ?? {};
  const id = useId();
  if (!isRecognizing) return null;
  return (
    <span className="flex min-h-11 basis-full items-center gap-2 sm:min-h-0">
      <Switch
        id={id}
        size="sm"
        checked={!quiet?.includes(meetingId)}
        onCheckedChange={(isOn) => void askRecorder("quiet", { meetingId, isOn: !isOn })}
      />
      <label htmlFor={id} className="text-muted-foreground text-sm">
        {t("Recognize voices")}
      </label>
    </span>
  );
}

export function StartRecording({ meeting }: { meeting: LocalEntity<"meeting"> }) {
  const start = useStartRecording();
  return (
    <Button onClick={() => void start(titled(meeting))}>
      <MicIcon data-icon="inline-start" />
      {t("Start recording")}
    </Button>
  );
}

function BringingNote({ meetingId, share, problem }: Bringing & { meetingId: string }) {
  if (problem) {
    return (
      <Note
        icon={TriangleAlertIcon}
        tone="red"
        action={
          <Button variant="ghost" size="sm" onClick={() => dismissBringing(meetingId)}>
            {t("Close")}
          </Button>
        }
      >
        <span role="alert">{problems[problem]}</span>
      </Note>
    );
  }
  return (
    <Note icon={LoaderIcon} tone="blue">
      <span role="status">{t("The recording is being read…")}</span>{" "}
      {share < 1 && (
        <span className="text-muted-foreground tabular-nums">{Math.floor(share * 100)} %</span>
      )}
    </Note>
  );
}

const titled = ({ id, data }: LocalEntity<"meeting">) => ({ id, title: data.title });

/** Next to the transcript of a meeting that is done, in case it goes on after all. */
export function RecordMore({ meeting }: { meeting: LocalEntity<"meeting"> }) {
  const state = useRecorder();
  const start = useStartRecording();
  if (!state || state.recording || state.isBusy || meeting.data.status !== "debriefed") return null;
  return (
    <Button variant="outline" size="sm" onClick={() => void start(titled(meeting))}>
      <MicIcon data-icon="inline-start" />
      {t("Record more")}
    </Button>
  );
}

function Problem({ problem }: { problem: RecorderProblem }) {
  return (
    <Note
      icon={TriangleAlertIcon}
      tone="red"
      action={
        <span className="flex flex-wrap gap-2">
          {problem === "notAllowed" && <OpenSettings about="microphone" />}
          <Button variant="ghost" size="sm" onClick={() => void askRecorder("dismiss", {})}>
            {t("Close")}
          </Button>
        </span>
      }
    >
      <span role="alert">{problems[problem]}</span>
    </Note>
  );
}

export const OpenSettings = ({ about }: { about: "microphone" | "system" | "typing" }) => (
  <Button
    variant="outline"
    size="sm"
    onClick={() => void askRecorder("settings", { label: about })}
  >
    {t("Allow it")}
  </Button>
);

const Controls = ({ isPaused, isCompact }: { isPaused: boolean; isCompact?: boolean }) => (
  <>
    <Button
      variant={isCompact ? "ghost" : "outline"}
      size={isCompact ? "icon-sm" : "sm"}
      aria-label={isPaused ? t("Go on recording") : t("Pause the recording")}
      onClick={isPaused ? resumeRecording : pauseRecording}
    >
      {isPaused ? <PlayIcon /> : <PauseIcon />}
      {!isCompact && (isPaused ? t("Go on") : t("Pause"))}
    </Button>
    <Button
      variant={isCompact ? "ghost" : "default"}
      size={isCompact ? "icon-sm" : "sm"}
      aria-label={t("End the recording")}
      onClick={stopRecording}
    >
      <SquareIcon />
      {!isCompact && t("End")}
    </Button>
  </>
);

/** Not read aloud every second. */
const Time = () => (
  <span aria-hidden="true" className="tabular-nums">
    {describeTime(useRecordedSeconds())}
  </span>
);

function Running() {
  const recording = useRecorder()?.recording;
  if (!recording) return null;
  const isPaused = recording.phase === "paused";
  return (
    <div className="flex flex-col gap-3">
      <Note
        icon={isPaused ? PauseIcon : MicIcon}
        tone={isPaused ? "amber" : "blue"}
        action={
          recording.phase !== "starting" && (
            <span className="flex flex-wrap gap-2">
              <Controls isPaused={isPaused} />
            </span>
          )
        }
      >
        <span role="status" className="font-medium">
          {nameOfPhase(recording)}
        </span>{" "}
        <Time />
      </Note>
      {recording.isDeaf && (
        <Note icon={TriangleAlertIcon} tone="amber" action={<OpenSettings about="system" />}>
          {t("unite hears only you. It may not listen to what the others say.")}
        </Note>
      )}
    </div>
  );
}

function nameOfPhase({ phase, isInterrupted }: { phase: string; isInterrupted: boolean }) {
  if (phase === "starting") return t("One moment…");
  if (isInterrupted) return t("Paused during the call");
  return phase === "paused" ? t("Paused") : t("Recording");
}

function Waiting({ id, isGivenUp }: { id: string; isGivenUp: boolean }) {
  const model = useRecorder()?.model;
  if (isGivenUp) {
    return (
      <Note
        icon={TriangleAlertIcon}
        tone="red"
        action={
          <span className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void askRecorder("retry", { id })}>
              {t("Try again")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void askRecorder("remove", { id })}>
              {t("Delete")}
            </Button>
          </span>
        }
      >
        {problems.notUnderstood}
      </Note>
    );
  }
  if (model && model.state !== "ready") {
    return (
      <Note icon={AudioLinesIcon} tone="amber" action={<LoadModel />}>
        <span role="status">
          {t("The transcript follows as soon as the speech model is here.")}
        </span>
      </Note>
    );
  }
  return (
    <Note icon={LoaderIcon} tone="blue">
      <span role="status">{t("The transcript is being written…")}</span>
    </Note>
  );
}

/** How far the speech model is, or a button to get it. */
export function LoadModel() {
  const model = useRecorder()?.model;
  if (!model || model.state === "ready") return null;
  if (model.state === "loading") {
    return (
      <span className="text-muted-foreground tabular-nums">
        {t("{percent} % loaded", { percent: Math.round(model.progress * 100) })}
      </span>
    );
  }
  return (
    <Button variant="outline" size="sm" onClick={() => void askRecorder("load", {})}>
      {t("Load now")}
    </Button>
  );
}

/** Everywhere else: that something is being recorded, and the way back to it. */
export function RecordingPill() {
  const recording = useRecorder()?.recording;
  const meeting = useEntity(recording?.meetingId, "meeting");
  const { actorId } = useFollowing();
  const { section, id } = useAddress();
  if (!recording?.meetingId || recording.phase === "starting" || id === recording.meetingId)
    return null;
  const isPaused = recording.phase === "paused";
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4",
        section === "messages" && id
          ? "mb-[calc(var(--bottom)+5.5rem)]"
          : "mb-[calc(var(--bottom)+1rem)]",
        // Whoever follows somebody has a pill there already.
        actorId && "pb-12",
      )}
    >
      <div className="glass pointer-events-auto flex h-11 max-w-full items-center gap-1 rounded-full pr-1.5 pl-1.5 text-sm">
        <a
          href={`/meetings/${recording.meetingId}`}
          className="flex h-8 min-w-0 items-center gap-2 rounded-full px-2.5 outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {isPaused ? (
            <PauseIcon aria-label={t("Paused")} className="size-4 shrink-0 text-tone-amber" />
          ) : (
            <MicIcon aria-label={t("Recording")} className="size-4 shrink-0 text-tone-blue" />
          )}
          <span className="max-w-40 truncate font-medium">
            {meeting?.data.title ?? t("Meeting")}
          </span>
          <Time />
        </a>
        <Controls isPaused={isPaused} isCompact />
      </div>
    </div>
  );
}
