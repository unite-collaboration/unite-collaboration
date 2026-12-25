import type { EntityType, UpdateData } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useCallback, useState } from "react";
import { toast } from "@/components/ui/toast";
import { followingFrom } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { projectFrom, projectOf } from "@/lib/opportunities";
import {
  bringPayments,
  followUp,
  type NextRecord,
  openTasksAbout,
  projectAfter,
  projectFromProposal,
} from "@/lib/proposals";
import { rememberedActor } from "@/lib/session";
import { type Change, type Missing, whatIsMissing } from "./use-change";
import { useClient } from "./use-sync";
import { today } from "./use-today";

export interface Question {
  target: Parameters<Change>[0];
  data: Record<string, unknown>;
  missing: Missing;
  answer: (isDone: boolean) => void;
}

interface Next extends NextRecord {
  onCreated?: (id: string) => void;
}

interface Offer {
  title: string;
  label: string;
  next: Next;
}

/** What usually comes after a change, unless it is there already. */
function offerAfter(client: SyncClient, id: string, data: Record<string, unknown>) {
  const entity = client.get(id);
  if (entity?.type === "opportunity" && data.stage === "won" && !projectOf(client, id)) {
    const won = entity as LocalEntity<"opportunity">;
    return {
      title: t("“{title}” is won", { title: won.data.name }),
      label: t("Start the project"),
      next: {
        type: "project",
        preset: projectFrom(won),
        suggest: { name: won.data.name },
        onCreated: (projectId: string) => bringPayments(client, projectId),
      },
    } satisfies Offer;
  }
  if (entity?.type !== "proposal") return undefined;
  const proposal = entity as LocalEntity<"proposal">;
  const { title } = proposal.data;
  if (data.status === "sent" && !openTasksAbout(client, id).length) {
    return {
      title: t("“{title}” was sent", { title }),
      label: t("Plan a follow-up"),
      next: followUp(client, proposal, rememberedActor()?.id ?? null, today()),
    } satisfies Offer;
  }
  if (data.status === "accepted" && !projectAfter(client, proposal)) {
    return {
      title: t("“{title}” was accepted", { title }),
      label: t("Start the project"),
      next: {
        ...projectFromProposal(client, proposal),
        onCreated: (projectId: string) => {
          void client.update("proposal", id, { projectId });
          bringPayments(client, projectId);
        },
      },
    } satisfies Offer;
  }
  return undefined;
}

/** Holds back a change until everything it needs is there, and offers what usually comes next. */
export function useQuestions() {
  const client = useClient();
  const [question, setQuestion] = useState<Question>();
  /** What somebody wants to go on with. */
  const [next, setNext] = useState<Next>();

  const save = useCallback(
    async ({ id, type }: Question["target"], given: Record<string, unknown>) => {
      const data = followingFrom(client, { id, type }, given);
      await client.update(type, id, data as UpdateData<EntityType>);
      const offer = offerAfter(client, id, data);
      if (!offer) return;
      const note = toast.add({
        type: "success",
        title: offer.title,
        actionProps: {
          children: offer.label,
          onClick: () => {
            setNext(offer.next);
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

  return { change, question, finish, next, closeNext: () => setNext(undefined) };
}
