import type { EntityType, UpdateData } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useCallback, useState } from "react";
import { toast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { projectFrom, projectOf } from "@/lib/opportunities";
import { type Change, type Missing, whatIsMissing } from "./use-change";
import { useClient } from "./use-sync";

export interface Question {
  target: Parameters<Change>[0];
  data: Record<string, unknown>;
  missing: Missing;
  answer: (isDone: boolean) => void;
}

/** Holds back a change until everything it needs is there, and offers what usually comes next. */
export function useQuestions() {
  const client = useClient();
  const [question, setQuestion] = useState<Question>();
  /** What is known about the project somebody wants to begin. */
  const [project, setProject] = useState<Record<string, unknown>>();

  const save = useCallback(
    async ({ id, type }: Question["target"], data: Record<string, unknown>) => {
      await client.update(type, id, data as UpdateData<EntityType>);
      if (type !== "opportunity" || data.stage !== "won" || projectOf(client, id)) return;
      const won = client.get(id) as LocalEntity<"opportunity"> | undefined;
      if (!won) return;
      const note = toast.add({
        type: "success",
        title: t("“{title}” is won", { title: won.data.name }),
        actionProps: {
          children: t("Start the project"),
          onClick: () => {
            setProject(projectFrom(won));
            toast.close(note);
          },
        },
      });
    },
    [client],
  );

  const change = useCallback<Change>(
    async (target, data) => {
      const missing = whatIsMissing(client, target, data);
      if (missing) {
        return new Promise((answer) => setQuestion({ target, data, missing, answer }));
      }
      await save(target, data);
      return true;
    },
    [client, save],
  );

  /** With what was missing, or with nothing if somebody changed their mind. */
  async function finish(more?: Record<string, unknown>, leadsTo?: string) {
    if (!question) return;
    setQuestion(undefined);
    if (more) {
      const { id } = question.target;
      if (leadsTo) await client.create("reference", { fromId: leadsTo, toId: id, kind: "source" });
      await save(question.target, { ...question.data, ...more });
    }
    question.answer(Boolean(more));
  }

  return { change, question, finish, project, closeProject: () => setProject(undefined) };
}
