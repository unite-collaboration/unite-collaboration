import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ChangeContext, type Missing } from "@/hooks/use-change";
import { type Question, useQuestions } from "@/hooks/use-questions";
import { useEntity } from "@/hooks/use-sync";
import { type Field, fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { CreateDialog } from "./create-record";
import { Picker } from "./picker";

/** Asks for what a change needs before it can be made, wherever in the app somebody makes it. */
export function Questions({ children }: { children: ReactNode }) {
  const { change, question, finish, project, closeProject } = useQuestions();
  // Stays there while the window fades away.
  const [last, setLast] = useState(question);
  if (question && question !== last) setLast(question);
  return (
    <ChangeContext value={change}>
      {children}
      <Dialog open={Boolean(question)} onOpenChange={(open) => !open && void finish()}>
        <DialogContent showCloseButton={false}>
          {last && (
            <Ask key={`${last.target.id}:${last.missing}`} question={last} onAnswer={finish} />
          )}
        </DialogContent>
      </Dialog>
      {project && (
        <CreateDialog
          type="project"
          preset={project}
          suggest={{ name: String(project.name) }}
          open
          onOpenChange={(open) => !open && closeProject()}
        />
      )}
    </ChangeContext>
  );
}

const questions: Record<Missing, { title: string; reason: string }> = {
  assigneeId: {
    title: t("Who does it?"),
    reason: t("Outside of the inbox, every task has somebody who does it."),
  },
  lostReason: {
    title: t("Why was it lost?"),
    reason: t("In a few words. That helps with the next one."),
  },
  outcome: {
    title: t("What does it lead to?"),
    reason: t("An accepted idea leads to a project or a task. Its progress comes from there."),
  },
};

const outcome: Field = {
  kind: "link",
  to: ["project", "task"],
  name: "outcome",
  label: t("Leads to"),
  required: true,
};

interface AskProps {
  question: Question;
  onAnswer: (more?: Record<string, unknown>, leadsTo?: string) => Promise<void>;
}

function Ask({ question: { target, data, missing }, onAnswer }: AskProps) {
  const { title, reason } = questions[missing];
  const entity = useEntity(target.id);
  const isTakenAway = missing === "assigneeId" && data.assigneeId === null;
  const [value, setValue] = useState(
    missing === "assigneeId" && !isTakenAway ? (rememberedActor()?.id ?? "") : "",
  );
  const field = missing === "outcome" ? outcome : fieldOf(target.type, missing);

  function submit(event: FormEvent) {
    event.preventDefault();
    const given = value.trim();
    if (!given) return;
    if (missing === "outcome") void onAnswer({}, given);
    else void onAnswer({ [missing]: given });
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {titleOf(entity) && <span className="font-medium">{titleOf(entity)}. </span>}
          {reason}
        </DialogDescription>
      </DialogHeader>
      {field && field.kind !== "text" ? (
        <Picker
          field={{ ...field, required: true }}
          value={value}
          aria-label={title}
          onChange={({ target }) => setValue(target.value)}
        />
      ) : (
        <Input
          value={value}
          aria-label={title}
          maxLength={500}
          autoComplete="off"
          onChange={({ target }) => setValue(target.value)}
        />
      )}
      <DialogFooter>
        {isTakenAway && (
          <Button
            variant="outline"
            className="sm:mr-auto"
            onClick={() => void onAnswer({ status: "inbox" })}
          >
            {t("Back to the inbox")}
          </Button>
        )}
        <Button variant="outline" onClick={() => void onAnswer()}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={!value.trim()}>
          {t("Save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
