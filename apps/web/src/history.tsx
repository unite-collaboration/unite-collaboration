import {
  type BlockChange,
  displayName,
  type EntityVersion,
  type TextPart,
  type VersionChanges,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { titleOf } from "./links";
import { Badge, colorOf } from "./presence";
import { useSync } from "./use-sync";

/** While someone is writing the history changes all the time. Reading it does not need that. */
const REFRESH_MS = 1_500;

const fieldNames: Record<string, string> = {
  title: "Title",
  name: "Name",
  description: "Description",
  targetId: "Belongs to",
  status: "Status",
  notes: "Notes",
  body: "Text",
  projectId: "Project",
  assigneeId: "Assignee",
  dueOn: "Due date",
};

/** Set once, and no news to anyone. */
const technicalFields = new Set(["hash", "size", "mimeType"]);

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

export function History({ entity }: { entity: LocalEntity<"task" | "document" | "file"> }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">History</summary>
      {open && <Entries entity={entity} />}
    </details>
  );
}

function Entries({ entity }: { entity: LocalEntity<"task" | "document" | "file"> }) {
  const [shown, setShown] = useState<number>();
  const url = `/api/entities/${entity.id}/history`;
  const versions = useLoaded<EntityVersion[]>(url, entity.updatedAt);
  if (!versions)
    return <p className="mt-2 text-muted-foreground">Available when you are online.</p>;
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
      className="grid justify-items-start gap-1 rounded-lg p-2 text-left hover:bg-muted"
    >
      <time className="text-muted-foreground text-xs" dateTime={entry.startedAt}>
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
  entity: LocalEntity<"task" | "document" | "file">;
  isCurrent: boolean;
}

function Changes({ url, entry, entity, isCurrent }: ChangesProps) {
  const client = useSync();
  const changes = useLoaded<VersionChanges>(url, entry.endedAt);
  if (!changes) return null;
  const { blocks } = changes;
  const fields = changes.fields.filter(({ field }) => !technicalFields.has(field));
  return (
    <div className="grid gap-2 border-border border-l-2 pl-3">
      {fields.map(({ field, parts }) => (
        <p key={field}>
          <span className="text-muted-foreground">{fieldNames[field] ?? field}: </span>
          <Parts parts={parts.map((part) => ({ ...part, text: describe(field, part.text) }))} />
        </p>
      ))}
      {blocks.map((block) => (
        <Block key={block.id} block={block} />
      ))}
      {!fields.length && !blocks.length && (
        <p className="text-muted-foreground">No visible changes.</p>
      )}
      {!isCurrent && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => void client.restore(entity.type, entity.id, entry.version)}
        >
          Restore this version
        </Button>
      )}
    </div>
  );

  /** Shows the name behind an id. */
  function describe(field: string, text: string) {
    if (field === "assigneeId") {
      const actor = client.actors.find(({ id }) => id === text);
      return actor ? displayName(actor, client.actors) : text;
    }
    return field === "projectId" || field === "targetId" ? titleOf(client.get(text)) || text : text;
  }
}

const notes: Partial<Record<BlockChange["kind"], string>> = {
  formatted: "Formatting changed: ",
  moved: "Moved: ",
};

function Block({ block }: { block: BlockChange }) {
  return (
    <p className="whitespace-pre-wrap break-words">
      {notes[block.kind] && <span className="text-muted-foreground">{notes[block.kind]}</span>}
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
        <del key={key} className="text-muted-foreground">
          {text}
        </del>
      );
    }
    return (
      <ins
        key={key}
        title={author && displayName(author, actors)}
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
