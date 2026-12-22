import type { BlockChange, EntityVersion, TextPart, VersionChanges } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect, useState } from "react";
import { Badge, colorOf } from "./presence";
import { useSync } from "./use-sync";

/** While someone is writing the history changes all the time. Reading it does not need that. */
const REFRESH_MS = 1_500;

const fieldNames: Record<string, string> = {
  title: "Title",
  status: "Status",
  notes: "Notes",
  body: "Text",
  projectId: "Project",
  assigneeId: "Assignee",
  dueOn: "Due date",
};

const summaries: Record<EntityVersion["operation"], string> = {
  create: "Created",
  update: "",
  delete: "Deleted",
  restore: "Restored",
};

/** Loads now, and again a moment after `key` changed. Undefined while there is no answer. */
function useLoaded<T>(url: string, key: string): T | undefined {
  const [result, setResult] = useState<T>();
  const [loadedUrl, setLoadedUrl] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const response = await fetch(url, { signal: controller.signal });
      if (response.ok) setResult((await response.json()) as T);
      setLoadedUrl(url);
    };
    const timer = setTimeout(() => void load().catch(() => {}), loadedUrl === url ? REFRESH_MS : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, key]);
  return result;
}

export function History({ entity }: { entity: LocalEntity<"task" | "document"> }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>History</summary>
      {open && <Entries entity={entity} />}
    </details>
  );
}

function Entries({ entity }: { entity: LocalEntity<"task" | "document"> }) {
  const [shown, setShown] = useState<number>();
  const url = `/api/entities/${entity.id}/history`;
  const versions = useLoaded<EntityVersion[]>(url, entity.updatedAt);
  if (!versions) return <p className="mt-2 text-neutral-600">Available when you are online.</p>;
  return (
    <ol className="mt-2 grid gap-3">
      {versions.map((entry) => (
        <li key={entry.version} className="grid gap-1">
          <Entry
            entry={entry}
            open={shown === entry.version}
            onToggle={() => setShown(shown === entry.version ? undefined : entry.version)}
          />
          {shown === entry.version && (
            <Changes
              url={`${url}/${entry.version}`}
              entry={entry}
              entity={entity}
              isCurrent={entry === versions[0]}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

interface EntryProps {
  entry: EntityVersion;
  open: boolean;
  onToggle: () => void;
}

function Entry({ entry, open, onToggle }: EntryProps) {
  const { actors } = useSync();
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="grid justify-items-start gap-1 rounded-md p-1 text-left hover:bg-neutral-100"
    >
      <time className="text-neutral-500 text-xs" dateTime={entry.startedAt}>
        {formatPeriod(entry.startedAt, entry.endedAt)}
      </time>
      {entry.changes.map(({ actorId, fields }) => {
        const actor = actors.find(({ id }) => id === actorId);
        const names = fields.map((field) => fieldNames[field] ?? field).join(", ");
        return (
          <span key={actorId} className="flex items-center gap-1.5">
            {actor && <Badge actor={actor} />}
            {summaries[entry.operation] || names}
          </span>
        );
      })}
    </button>
  );
}

interface ChangesProps {
  url: string;
  entry: EntityVersion;
  entity: LocalEntity<"task" | "document">;
  isCurrent: boolean;
}

function Changes({ url, entry, entity, isCurrent }: ChangesProps) {
  const client = useSync();
  const changes = useLoaded<VersionChanges>(url, entry.endedAt);
  if (!changes) return null;
  const { fields, blocks } = changes;
  return (
    <div className="grid gap-2 border-neutral-200 border-l-2 pl-3">
      {fields.map(({ field, parts }) => (
        <p key={field}>
          <span className="text-neutral-500">{fieldNames[field] ?? field}: </span>
          <Parts parts={parts.map((part) => ({ ...part, text: describe(field, part.text) }))} />
        </p>
      ))}
      {blocks.map((block) => (
        <Block key={block.id} block={block} />
      ))}
      {!fields.length && !blocks.length && <p className="text-neutral-600">No visible changes.</p>}
      {!isCurrent && (
        <button
          type="button"
          className="justify-self-start underline"
          onClick={() => void client.restore(entity.type, entity.id, entry.version)}
        >
          Restore this version
        </button>
      )}
    </div>
  );

  /** Shows the name behind an id. */
  function describe(field: string, text: string) {
    if (field === "assigneeId") return client.actors.find(({ id }) => id === text)?.name ?? text;
    const linked = field === "projectId" ? client.get(text) : undefined;
    return linked && "name" in linked.data ? linked.data.name : text;
  }
}

const notes: Partial<Record<BlockChange["kind"], string>> = {
  formatted: "Formatting changed: ",
  moved: "Moved: ",
};

function Block({ block }: { block: BlockChange }) {
  return (
    <p className="whitespace-pre-wrap break-words">
      {notes[block.kind] && <span className="text-neutral-500">{notes[block.kind]}</span>}
      <Parts parts={block.parts} />
    </p>
  );
}

function Parts({ parts }: { parts: TextPart[] }) {
  const { actors } = useSync();
  return parts.map(({ kind, text, actorId }, index) => {
    const author = actors.find(({ id }) => id === actorId);
    const key = `${index}:${kind}`;
    if (kind === "same") return <span key={key}>{text}</span>;
    if (kind === "removed") {
      return (
        <del key={key} className="text-neutral-500">
          {text}
        </del>
      );
    }
    return (
      <ins
        key={key}
        title={author?.name}
        className="bg-green-50 no-underline"
        style={{ borderBottom: `2px solid ${author ? colorOf(actors, author.id) : "#15803d"}` }}
      >
        {text}
      </ins>
    );
  });
}

function formatPeriod(start: string, end: string) {
  const format = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  return format.formatRange(new Date(start), new Date(end));
}
