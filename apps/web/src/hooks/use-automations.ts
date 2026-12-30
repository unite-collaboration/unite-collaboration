import { automationsFor } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "@/components/ui/toast";
import { useOwnAgent } from "@/lib/agent";
import { isForNewFiles } from "@/lib/automation-templates";
import {
  type Automation,
  belongsToOther,
  byNewest,
  isMine,
  type Run,
  requestOf,
  stateOfRun,
} from "@/lib/automations";
import { addFiles } from "@/lib/files";
import { n, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { isPageOf, navigate } from "@/lib/route";
import { useActors, useClient, useList } from "./use-sync";
import { useNow } from "./use-today";

/** Says something once, with a way to go on. */
function tell(title: string, label: string, run: () => void, more: object = {}) {
  const note = toast.add({
    title,
    ...more,
    actionProps: {
      children: label,
      onClick: () => {
        run();
        toast.close(note);
      },
    },
  });
}

/** Gives an automation to the Claude of this person, for what it is about. Nobody can start that of somebody else. */
export function useStart() {
  const client = useClient();
  const agent = useOwnAgent();
  return useCallback(
    async (automationId: string, aboutId: string | null = null) => {
      if (!agent) {
        tell(t("Your Claude is not connected"), t("Connect"), () => navigate("/settings/claude"), {
          type: "error",
        });
        return false;
      }
      const isRunning = client
        .list("run")
        .some(
          (run) =>
            run.data.automationId === automationId &&
            run.data.aboutId === aboutId &&
            isMine(client.actors, run) &&
            stateOfRun(run) === "running",
        );
      if (!isRunning) await client.create("run", { automationId, aboutId });
      return true;
    },
    [client, agent],
  );
}

/** Every run of an automation, the newest first. */
export const useRunsOf = (automationId: string) =>
  useList("run")
    .filter(({ data }) => data.automationId === automationId)
    .toSorted(byNewest);

/** What this person can let Claude do with a record. */
export function useOffers(thing: Pick<LocalEntity, "type" | "data">): Automation[] {
  const actors = useActors();
  const agent = useOwnAgent();
  const automations = useList("automation");
  const moment = useNow();
  return agent ? automationsFor(automations, thing, moment, (each) => isMine(actors, each)) : [];
}

/** Of each automation the last time it was about this, as long as it is not finished, and what came of the last one of all. */
export function useRunsAbout(id: string): Run[] {
  const runs = useList("run")
    .filter(({ data }) => data.aboutId === id)
    .toSorted(byNewest);
  const seen = new Set<string>();
  return runs.filter((run, index) => {
    const key = `${run.data.automationId} ${run.createdBy}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return index === 0 || stateOfRun(run) !== "done";
  });
}

/**
 * Files somebody has dropped without saying where they belong. They are added, and whoever has an automation for new files
 * has nothing more to do: the server starts it. `onOffer` is for whoever has none yet.
 */
export function useSortIn(onOffer: (fileId: string) => void) {
  const client = useClient();
  const start = useStart();
  const agent = useOwnAgent();
  return useCallback(
    async (files: readonly File[]) => {
      const added: string[] = [];
      const problem = await addFiles(client, files, undefined, (_, id) => added.push(id));
      if (problem) toast.add({ type: "error", title: problem });
      const [first] = added;
      if (!first) return;
      const name = files.length === 1 ? (files[0]?.name ?? "") : "";
      const show = () =>
        navigate(added.length === 1 ? hrefOf({ type: "file", id: first }) : "/files");
      const isOwn = (each: Automation) => isMine(client.actors, each);
      const forFiles = client.list("automation").filter(({ data }) => data.recordType === "file");
      const own = forFiles.find((each) => isOwn(each) && isForNewFiles(each.data));
      if (agent && own) {
        const title = name
          ? t("{name} is here. Claude takes care of it.", { name })
          : n(added.length, "{n} file is here.", "{n} files are here. Claude takes care of them.");
        return tell(title, t("Show"), show, { type: "success" });
      }
      const title = name
        ? t("{name} is here", { name })
        : n(added.length, "{n} file is here.", "{n} files are here.");
      const other = forFiles.find(isOwn) ?? forFiles[0];
      if (agent) {
        const sort = async () => {
          if (!other) return onOffer(first);
          for (const id of added) await start(other.id, id);
        };
        return tell(title, t("Let Claude sort it in"), () => void sort(), { type: "success" });
      }
      tell(title, t("Show"), show, { type: "success" });
    },
    [client, start, agent, onOffer],
  );
}

/** Says when something is finished that this person has started, unless they are looking at it. */
export function useRunNotes() {
  const client = useClient();
  const runs = useList("run");
  const running = useRef(new Set<string>());
  useEffect(() => {
    for (const run of runs) {
      const state = stateOfRun(run);
      if (state === "running") {
        if (!run.data.byItself && isMine(client.actors, run)) running.current.add(run.id);
      } else if (running.current.delete(run.id)) noteEnd(client, run);
    }
  }, [client, runs]);
}

function noteEnd(client: ReturnType<typeof useClient>, run: Run) {
  const { automationId, aboutId } = run.data;
  const about = client.get(aboutId ?? "");
  if (isPageOf(automationId) || (about && isPageOf(about.id))) return;
  const state = stateOfRun(run);
  const { answer = "", taskId = "" } = requestOf(run);
  const task = client.get(taskId);
  const title = titleOf((state === "asks" && task) || about || client.get(automationId));
  // What is finished is at what it was about, and what is to be done in the task.
  const place = state === "asks" ? task : state === "done" ? about : undefined;
  const href = hrefOf(place ?? { type: "automation", id: automationId });
  const [name, type] = {
    asks: [t("Claude has a task for you: {title}", { title }), "info"],
    failed: [t("Claude could not finish: {title}", { title }), "error"],
    done: [t("Claude is finished: {title}", { title }), "success"],
    running: ["", ""],
  }[state];
  tell(name ?? "", t("Show"), () => navigate(href), {
    type,
    description: answer.split("\n")[0]?.slice(0, 160),
  });
}

/** Whether Claude is still at another one. It does what one person has started one after the other. */
export function useIsQueued(run: Run) {
  const runs = useList("run");
  if (run.request?.state !== "waiting") return false;
  return runs.some(
    ({ id, createdBy, request }) =>
      id !== run.id &&
      createdBy === run.createdBy &&
      (request?.state === "called" || request?.state === "working"),
  );
}

/** The run that waits for this task, or went on because of it. */
export const useQuestion = (taskId: string) =>
  useList("run").find(({ request }) => request?.taskId === taskId);

/** Whether this person can only read its title and its text. The server decides the same. */
export function useIsOthers(entity: LocalEntity) {
  const actors = useActors();
  const run = useQuestion(entity.id);
  return belongsToOther(actors, entity) || (run !== undefined && !isMine(actors, run));
}
