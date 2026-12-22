import { type EntityVersion, type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { Badge, colorOf, useVisitors } from "./presence";
import { useSync } from "./use-sync";

const SAVE_DELAY_MS = 400;

export function TaskPanel({ task, onClose }: { task: LocalEntity<"task">; onClose: () => void }) {
  const client = useSync();

  useEffect(() => {
    client.setFocus({ entityId: task.id, field: null, activity: "viewing" });
    return () => client.setFocus(null);
  }, [client, task.id]);

  return (
    <aside
      aria-label="Task"
      className="grid w-full content-start gap-4 border-neutral-200 border-l p-4 md:w-96"
    >
      <button type="button" className="justify-self-end text-sm underline" onClick={onClose}>
        Close
      </button>
      <TextField task={task} field="title" label="Title" />
      <label className="grid gap-1 text-sm">
        Status
        <select
          className="field"
          value={task.data.status}
          onChange={(event) =>
            void client.update("task", task.id, { status: event.target.value as TaskStatus })
          }
        >
          {taskStatuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </label>
      <TextField task={task} field="notes" label="Notes" multiline />
      <Comments targetId={task.id} />
      <History task={task} />
      <button
        type="button"
        className="justify-self-start text-red-700 text-sm underline"
        onClick={() => void client.delete("task", task.id)}
      >
        Delete task
      </button>
    </aside>
  );
}

interface TextFieldProps {
  task: LocalEntity<"task">;
  field: "title" | "notes";
  label: string;
  multiline?: boolean;
}

/**
 * Saves shortly after you stop typing. Once saved, the field shows the stored text again, so that
 * changes by others appear and are never overwritten by an old draft.
 */
function TextField({ task, field, label, multiline }: TextFieldProps) {
  const client = useSync();
  const id = useId();
  const visitors = useVisitors(task.id, field);
  const [draft, setDraft] = useState<string>();
  const stored = task.data[field];
  const invalid = field === "title" && draft !== undefined && !draft.trim();

  const save = useCallback(
    async (text: string) => {
      await client.update("task", task.id, { [field]: text });
      setDraft((current) => (current === text ? undefined : current));
    },
    [client, task.id, field],
  );

  useEffect(() => {
    if (draft === undefined || invalid) return;
    const timer = setTimeout(() => void save(draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, invalid, save]);

  function finish() {
    if (invalid) setDraft(undefined);
    else if (draft !== undefined) void save(draft);
    client.setFocus({ entityId: task.id, field: null, activity: "viewing" });
  }

  const [first] = visitors;
  const props = {
    className: "field",
    value: draft ?? stored,
    "aria-invalid": invalid,
    style: first && { outline: `2px solid ${colorOf(first.actor.id)}` },
    onFocus: () => client.setFocus({ entityId: task.id, field, activity: "editing" }),
    onBlur: finish,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
  };
  return (
    <div className="grid gap-1 text-sm">
      <div className="flex gap-2">
        <label htmlFor={id}>{label}</label>
        {visitors.map(({ sessionId, actor, editing }) => (
          <Badge key={sessionId} actor={actor} editing={editing} />
        ))}
      </div>
      {multiline ? (
        <textarea id={id} rows={6} maxLength={100_000} {...props} />
      ) : (
        <input id={id} maxLength={500} {...props} />
      )}
    </div>
  );
}

function Comments({ targetId }: { targetId: string }) {
  const client = useSync();
  const comments = client
    .list("comment")
    .filter(({ data }) => data.targetId === targetId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body")).trim();
    if (body) void client.create("comment", { targetId, body });
    form.reset();
  }

  return (
    <section className="grid gap-2 text-sm">
      <h3>Comments</h3>
      {comments.map(({ id, createdBy, data }) => {
        const author = client.actors.find((actor) => actor.id === createdBy);
        return (
          <div key={id} className="grid justify-items-start gap-1">
            {author && <Badge actor={author} />}
            <p className="whitespace-pre-wrap break-words">{data.body}</p>
          </div>
        );
      })}
      <form onSubmit={add}>
        <input
          name="body"
          aria-label="Comment"
          placeholder="Add a comment"
          className="field w-full"
        />
      </form>
    </section>
  );
}

function History({ task }: { task: LocalEntity<"task"> }) {
  const client = useSync();
  const [versions, setVersions] = useState<EntityVersion[]>();
  const { id, version } = task;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new version means a longer history.
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/entities/${id}/history`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : undefined))
      .then(setVersions)
      .catch(() => {});
    return () => controller.abort();
  }, [id, version]);

  return (
    <details className="text-sm">
      <summary>History</summary>
      {!versions && <p className="text-neutral-600">Available when you are online.</p>}
      <ol className="mt-2 grid gap-2">
        {versions?.map((entry) => (
          <li key={entry.version} className="flex items-baseline gap-2">
            <span className="flex-1">
              {client.actors.find((actor) => actor.id === entry.actorId)?.name}: {entry.operation}{" "}
              {entry.operation === "update" && entry.changed.join(", ")}
              <time className="block text-neutral-500 text-xs" dateTime={entry.at}>
                {new Date(entry.at).toLocaleString()}
              </time>
            </span>
            {entry.version !== version && (
              <button
                type="button"
                className="underline"
                onClick={() => void client.restore("task", id, entry.version)}
              >
                Restore
              </button>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
