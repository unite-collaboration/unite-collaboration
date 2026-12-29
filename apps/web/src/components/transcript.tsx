import { describeTime, MAX_UTTERANCE_LENGTH, type Utterance } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  MessageSquareQuoteIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  UserPenIcon,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { useBringing } from "@/hooks/use-add-transcript";
import { type Participant, useAttendees } from "@/hooks/use-attendees";
import { useLiveOf } from "@/hooks/use-recorder";
import { type UtteranceChange, useTranscript } from "@/hooks/use-transcript";
import { pointOutFar, waitFor } from "@/lib/blocks";
import { n, t } from "@/lib/i18n";
import { dayOfMeeting } from "@/lib/meetings";
import { endOf } from "@/lib/recorded";
import { CreateDialog } from "./create-record";
import { LiveTranscript, TranscriptToCome } from "./live-transcript";
import { ParticipantFace } from "./participant-face";
import { RecordMore } from "./recording";
import { SpeakerPicker } from "./speaker-picker";
import { AddToTranscript, TranscriptDrop } from "./transcript-drop";

interface TranscriptProps {
  meeting: LocalEntity<"meeting">;
  /** Where to begin, in seconds. */
  at: number | undefined;
  /** Changes whenever somebody asks for a place, also for the same one again. */
  asked: number;
}

/** What was said, word for word. Thousands of lines, of which the browser only draws those in sight. */
export function Transcript({ meeting, at, asked }: TranscriptProps) {
  const { utterances, change, changeSpeaker, remove, setEditing } = useTranscript(meeting.id);
  const attendees = useAttendees(meeting.id);
  const [find, setFind] = useState("");
  const [quoted, setQuoted] = useState<Utterance>();
  const [isRemoving, setIsRemoving] = useState(false);
  const live = useLiveOf(meeting.id);
  const bringing = useBringing(meeting.id);
  const list = useRef<HTMLOListElement>(null);
  const isLoaded = utterances !== undefined && utterances.length > 0;

  const goTo = useCallback((seconds: number) => {
    setFind("");
    waitFor(() => lineAt(list.current, seconds), pointOutFar);
  }, []);

  // `asked`: asking again leads there again
  useEffect(() => {
    if (isLoaded && at !== undefined) goTo(at);
  }, [isLoaded, at, asked, goTo]);

  const speakers = useMemo(() => {
    const found = new Map<string, Utterance>();
    for (const each of utterances ?? [])
      if (!found.has(each.speaker)) found.set(each.speaker, each);
    return [...found.values()];
  }, [utterances]);
  const known = useMemo(() => new Map(attendees.map((each) => [each.id, each])), [attendees]);

  if (!utterances) return null;
  const goesOn = live && <LiveTranscript meetingId={meeting.id} shift={endOf(utterances)} />;
  if (!utterances.length) {
    if (goesOn) return goesOn;
    return bringing && !bringing.problem ? (
      <TranscriptToCome />
    ) : (
      <TranscriptDrop meeting={meeting} />
    );
  }
  const words = find.trim().toLowerCase();
  const shown = words
    ? utterances.filter(({ text }) => text.toLowerCase().includes(words))
    : utterances;
  const speaking = attendees.find(({ id }) => id === quoted?.attendeeId);

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="h-8 w-56">
          <InputGroupInput
            type="search"
            aria-label={t("Search in the transcript")}
            placeholder={t("Search in the transcript")}
            value={find}
            onChange={({ target }) => setFind(target.value)}
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <span role="status" className="text-muted-foreground">
          {n(shown.length, "{n} utterance", "{n} utterances")}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <RecordMore meeting={meeting} />
          <AddToTranscript meeting={meeting} />
          <Button
            variant="ghost"
            size="icon-sm"
            title={t("Delete the transcript")}
            aria-label={t("Delete the transcript")}
            className="text-muted-foreground"
            onClick={() => setIsRemoving(true)}
          >
            <Trash2Icon />
          </Button>
        </span>
      </div>
      <section aria-label={t("Who speaks")} className="flex flex-wrap items-center gap-2">
        <UserPenIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        {speakers.map(({ speaker, attendeeId }) => (
          <SpeakerPicker
            key={speaker}
            meetingId={meeting.id}
            speaker={speaker}
            name={known.get(attendeeId ?? "")?.name ?? (speaker || t("Unknown"))}
            attendeeId={known.has(attendeeId ?? "") ? (attendeeId ?? undefined) : undefined}
            attendees={attendees}
            onChange={(changes) => changeSpeaker(speaker, changes)}
          />
        ))}
      </section>
      <ol ref={list} aria-label={t("Transcript")} className="flex flex-col">
        {shown.map((each, index) => (
          <Line
            key={each.id}
            utterance={each}
            who={known.get(each.attendeeId ?? "")}
            name={known.get(each.attendeeId ?? "")?.name ?? (each.speaker || t("Unknown"))}
            isNext={!words && index > 0 && isSameSpeaker(shown[index - 1], each)}
            onGo={words ? goTo : undefined}
            onChange={change}
            onQuote={setQuoted}
            onEditing={setEditing}
          />
        ))}
      </ol>
      {!words && goesOn}
      {quoted && (
        <CreateDialog
          type="feedback"
          preset={{
            meetingId: meeting.id,
            at: quoted.at === null ? null : Math.floor(quoted.at),
            companyId: speaking?.companyId ?? meeting.data.companyId,
            contactId: speaking?.contactId ?? null,
            saidOn: dayOfMeeting(meeting.data),
          }}
          suggest={{ statement: quoted.text.replace(/\s+/g, " ").slice(0, 1_000) }}
          open
          onOpenChange={(open) => !open && setQuoted(undefined)}
        />
      )}
      <AlertDialog open={isRemoving} onOpenChange={setIsRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Delete the transcript for good?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "What was said is gone for everyone, also from the search. The meeting and its other texts stay. This cannot be undone.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setIsRemoving(false);
                void remove();
              }}
            >
              {t("Delete for good")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const isSameSpeaker = (a: Utterance | undefined, b: Utterance) =>
  a?.speaker === b.speaker && a.attendeeId === b.attendeeId;

/** The last line that had begun by then. */
function lineAt(list: HTMLElement | null, seconds: number) {
  let found: HTMLElement | undefined;
  for (const line of list?.querySelectorAll<HTMLElement>("[data-at]") ?? []) {
    if (Number(line.dataset.at) > seconds) break;
    found = line;
  }
  return found ?? list?.querySelector<HTMLElement>("[data-at]");
}

interface LineProps {
  utterance: Utterance;
  /** If somebody has said so. */
  who: Participant | undefined;
  name: string;
  /** Whether the same person simply goes on. */
  isNext: boolean;
  /** Leads to where it was said, from what was found. */
  onGo: ((at: number) => void) | undefined;
  onChange: (id: string, changes: UtteranceChange) => void;
  onQuote: (utterance: Utterance) => void;
  onEditing: (isEditing: boolean) => void;
}

const Line = memo(function Line(props: LineProps) {
  const { utterance, who, name, isNext, onGo, onChange, onQuote, onEditing } = props;
  const { id, at, text } = utterance;
  const [draft, setDraft] = useState<string>();
  const time = at !== null && describeTime(at);
  const edit = (value: string | undefined) => {
    setDraft(value);
    onEditing(value !== undefined);
  };
  return (
    <li
      data-at={at ?? undefined}
      // What is out of sight is not laid out, however long the meeting was.
      className="group/line grid grid-cols-[4rem_1fr] gap-x-2 rounded-lg px-2 py-1 [contain-intrinsic-size:auto_3rem] [content-visibility:auto] hover:bg-muted/50"
    >
      <span className="pt-px text-muted-foreground text-xs leading-5 tabular-nums">
        {time && onGo ? (
          <button
            type="button"
            className="cursor-pointer hover:text-foreground hover:underline"
            onClick={() => onGo(at ?? 0)}
          >
            {time}
          </button>
        ) : (
          time
        )}
      </span>
      <div className="flex min-w-0 flex-col">
        {!isNext && (
          <span className="flex items-center gap-1.5 font-medium">
            {who && <ParticipantFace who={who} />}
            {name}
          </span>
        )}
        {draft === undefined ? (
          <div className="flex items-start gap-2">
            <p className="wrap-anywhere min-w-0 flex-1 whitespace-pre-wrap leading-5">{text}</p>
            <span className="flex shrink-0 text-muted-foreground focus-within:opacity-100 group-hover/line:opacity-100 pointer-fine:opacity-0">
              <Button
                variant="ghost"
                size="icon-xs"
                title={t("Keep as feedback")}
                aria-label={t("Keep as feedback")}
                onClick={() => onQuote(utterance)}
              >
                <MessageSquareQuoteIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                title={t("Correct")}
                aria-label={t("Correct")}
                onClick={() => edit(text)}
              >
                <PencilIcon />
              </Button>
            </span>
          </div>
        ) : (
          <form
            className="flex flex-col gap-2 py-1"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim() && draft !== text) onChange(id, { text: draft.trim() });
              edit(undefined);
            }}
          >
            <Textarea
              ref={(element) => element?.focus()}
              rows={2}
              maxLength={MAX_UTTERANCE_LENGTH}
              aria-label={t("What was said")}
              value={draft}
              onChange={({ target }) => setDraft(target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") edit(undefined);
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <p className="text-muted-foreground text-xs">
              {t("What stood there before is gone for good, also from the history.")}
            </p>
            <span className="flex flex-wrap gap-2">
              <Button type="submit" size="sm">
                {t("Save")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => edit(undefined)}>
                {t("Cancel")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange(id, { text: t("[private, left out]") });
                  edit(undefined);
                }}
              >
                {t("Leave out as private")}
              </Button>
            </span>
          </form>
        )}
      </div>
    </li>
  );
});
