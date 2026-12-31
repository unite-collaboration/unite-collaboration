import {
  type Actor,
  canBeMentioned,
  displayName,
  findRecordLinks,
  fromFieldText,
  type RecordLink,
  toFieldText,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo, useRef, useState } from "react";
import { useAgentName } from "@/lib/agent";
import { language } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { findRecords } from "@/lib/records";
import { rememberedActor } from "@/lib/session";
import { useActors, useClient } from "./use-sync";

export interface Suggestion {
  /** What is written after the @. */
  name: string;
  label: string;
  actor?: Actor;
  record?: LocalEntity;
}

const MAX_SUGGESTIONS = 6;

interface Options {
  /** Whether the agent can be called here. */
  hasAgent: boolean;
  /** Whether records can be named as well. */
  hasRecords: boolean;
  /** What is there to begin with. */
  text: string;
}

/** Suggests whom or what to mention while somebody writes a name after an @. */
export function useMentions(
  input: { current: HTMLInputElement | HTMLTextAreaElement | null },
  { hasAgent, hasRecords, text }: Options,
) {
  const actors = useActors();
  const client = useClient();
  /** The field shows only their titles. */
  const named = useRef<RecordLink[]>(findRecordLinks(text));
  const [query, setQuery] = useState<string>();
  const [index, setIndex] = useState(0);
  const own = rememberedActor()?.id;
  const agentName = useAgentName();

  const all: Suggestion[] = [
    ...(hasAgent ? [{ name: agentName.toLowerCase(), label: agentName }] : []),
    ...actors
      .filter((actor) => canBeMentioned(actor) && actor.id !== own)
      .map((actor) => ({ name: actor.name, label: displayName(actor, actors, language), actor })),
  ];
  const people =
    query === undefined
      ? []
      : all
          .filter(({ name }) => name.toLowerCase().startsWith(query.toLowerCase()))
          .slice(0, MAX_SUGGESTIONS);
  const records = useMemo((): Suggestion[] => {
    if (!hasRecords || query === undefined) return [];
    // Whoever has been named already is followed by the rest of the sentence.
    const isDone = [...actors, ...named.current.map(({ title }) => ({ name: title }))].some(
      ({ name }) => query.toLowerCase().startsWith(`${name.toLowerCase()} `),
    );
    if (isDone) return [];
    return findRecords(client, query, () => false)
      .slice(0, MAX_SUGGESTIONS)
      .map((record) => ({ name: titleOf(record), label: titleOf(record), record }));
  }, [actors, client, hasRecords, query]);
  const suggestions = [...people, ...records];

  /** Call it whenever the text or the cursor may have changed. */
  const update = () => {
    const element = input.current;
    const before = element?.value.slice(0, element.selectionStart ?? 0);
    const found = before?.match(/(?:^|[^\p{L}\p{N}_@.])@([^@\n]{0,50})$/u)?.[1];
    if (found !== query) setIndex(0);
    setQuery(found);
  };

  const choose = ({ name, record }: Suggestion) => {
    const element = input.current;
    if (!element || query === undefined) return;
    const end = element.selectionStart ?? 0;
    if (record) named.current.push({ type: record.type, id: record.id, title: name });
    element.setRangeText(`${name} `, end - query.length, end, "end");
    element.focus();
    setQuery(undefined);
  };

  return {
    suggestions,
    index,
    fieldText: toFieldText(text),
    /** What to keep of the text in the field. */
    read: (written: string) => fromFieldText(written, named.current),
    /** After it was sent. */
    forget: () => {
      named.current = [];
    },
    update,
    choose,
    close: () => setQuery(undefined),
    /** Returns true if the key was meant for the suggestions. */
    onKey: (key: string): boolean => {
      const selected = suggestions[index];
      if (!selected) return false;
      if (key === "ArrowDown" || key === "ArrowUp") {
        const step = key === "ArrowDown" ? 1 : suggestions.length - 1;
        setIndex((index + step) % suggestions.length);
      } else if (key === "Escape") setQuery(undefined);
      // "@Anna" is complete, so Enter sends the comment.
      else if (
        key === "Enter" &&
        !selected.record &&
        selected.name.toLowerCase() === query?.toLowerCase()
      )
        return false;
      else if (key === "Enter" || key === "Tab") choose(selected);
      else return false;
      return true;
    },
  };
}
