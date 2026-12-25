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
import { useSync } from "@/hooks/use-sync";
import { colorOf } from "@/lib/faces";
import { describeValue, fieldOf, labelOf } from "@/lib/fields";
import { language, locale, t } from "@/lib/i18n";
import { Person } from "./presence";

/** While someone is writing the history changes all the time. Reading it does not need that. */
const REFRESH_MS = 1_500;

/** Set once, and no news to anyone. */
const technicalFields = new Set(["hash", "size", "mimeType"]);

const summaries: Record<EntityVersion["operation"], string> = {
  create: t("created this"),
  update: "",
  delete: t("deleted this"),
  restore: t("restored this"),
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

/** Who changed what and when. Only loaded when somebody looks at it. */
export function History({ entity }: { entity: LocalEntity }) {
  const [shown, setShown] = useState<number>();
  const url = `/api/entities/${entity.id}/history`;
  const versions = useLoaded<EntityVersion[]>(url, entity.updatedAt);
  if (!versions)
    return <p className="text-muted-foreground">{t("Available when you are online.")}</p>;
  return (
    <ol aria-label={t("History")} className="flex flex-col gap-1">
      {versions.map((entry) => (
        <li key={entry.version} className="flex flex-col gap-2">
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
      className="-mx-2 flex flex-col items-start gap-1.5 rounded-lg p-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <time className="text-muted-foreground text-xs" dateTime={entry.startedAt}>
        {formatPeriod(entry.startedAt, entry.endedAt)}
      </time>
      {entry.changes.map(({ actorId, fields }) => {
        const actor = actors.find(({ id }) => id === actorId);
        // When something was closed follows from its status.
        const told = fields.filter((field) => field !== "closedAt" || fields.length === 1);
        const names = t("changed {fields}", { fields: told.map(nameOfField).join(", ") });
        return (
          <span key={actorId} className="flex items-start gap-2">
            {actor && <Person actor={actor} />}
            <span className="pt-0.5">
              {actor && (
                <span className="font-medium">{displayName(actor, actors, language)} </span>
              )}
              {summaries[entry.operation] || names}
            </span>
          </span>
        );
      })}
    </button>
  );
}

interface ChangesProps {
  url: string;
  entry: EntityVersion;
  entity: LocalEntity;
  isCurrent: boolean;
}

function Changes({ url, entry, entity, isCurrent }: ChangesProps) {
  const client = useSync();
  const changes = useLoaded<VersionChanges>(url, entry.endedAt);
  if (!changes) return null;
  const { blocks } = changes;
  const fields = changes.fields.filter(({ field }) => !technicalFields.has(field));
  return (
    <div className="flex flex-col items-start gap-2 border-l-2 pl-3">
      {fields.map(({ field, parts }) => (
        <p key={field}>
          <span className="text-muted-foreground">{labelOf(field)}: </span>
          <Parts parts={parts.map((part) => ({ ...part, text: describe(field, part.text) }))} />
        </p>
      ))}
      {blocks.map((block) => (
        <Block key={block.id} block={block} />
      ))}
      {!fields.length && !blocks.length && (
        <p className="text-muted-foreground">{t("No visible changes.")}</p>
      )}
      {!isCurrent && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void client.restore(entity.type, entity.id, entry.version)}
        >
          {t("Restore this version")}
        </Button>
      )}
    </div>
  );

  function describe(field: string, text: string) {
    return describeValue(client, fieldOf(entity.type, field), text) || text;
  }
}

const notes: Partial<Record<BlockChange["kind"], string>> = {
  formatted: `${t("Formatting changed")}: `,
  moved: `${t("Moved")}: `,
};

function Block({ block }: { block: BlockChange }) {
  return (
    <p className="wrap-anywhere whitespace-pre-wrap">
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
        title={author && displayName(author, actors, language)}
        className="bg-muted no-underline"
        style={{ borderBottom: `2px solid ${colorOf(actors, author?.id ?? "")}` }}
      >
        {text}
      </ins>
    );
  });
}

/** Nouns are not written small in German. */
const nameOfField = (field: string) =>
  language === "de" ? labelOf(field) : labelOf(field).toLowerCase();

function formatPeriod(start: string, end: string) {
  const isLongAgo = new Date(start).getFullYear() !== new Date().getFullYear();
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    ...(isLongAgo && { year: "numeric" }),
  });
  return format.formatRange(new Date(start), new Date(end));
}
