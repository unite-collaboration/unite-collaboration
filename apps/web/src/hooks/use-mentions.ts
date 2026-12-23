import { type Actor, canBeMentioned, displayName } from "@unite/contracts";
import { useState } from "react";
import { language } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { useActors } from "./use-sync";

export interface Suggestion {
  /** What is written after the @. */
  name: string;
  label: string;
  actor?: Actor;
}

const MAX_SUGGESTIONS = 6;

/** Suggests whom to mention while somebody writes a name after an @. */
export function useMentions(
  input: { current: HTMLInputElement | HTMLTextAreaElement | null },
  hasClaude: boolean,
) {
  const actors = useActors();
  const [query, setQuery] = useState<string>();
  const [index, setIndex] = useState(0);
  const own = rememberedActor()?.id;

  const all: Suggestion[] = [
    ...(hasClaude ? [{ name: "claude", label: "Claude" }] : []),
    ...actors
      .filter((actor) => canBeMentioned(actor) && actor.id !== own)
      .map((actor) => ({ name: actor.name, label: displayName(actor, actors, language), actor })),
  ];
  const suggestions =
    query === undefined
      ? []
      : all
          .filter(({ name }) => name.toLowerCase().startsWith(query.toLowerCase()))
          .slice(0, MAX_SUGGESTIONS);

  /** Call it whenever the text or the cursor may have changed. */
  const update = () => {
    const element = input.current;
    const before = element?.value.slice(0, element.selectionStart ?? 0);
    const found = before?.match(/(?:^|[^\p{L}\p{N}_@.])@([^@\n]{0,50})$/u)?.[1];
    if (found !== query) setIndex(0);
    setQuery(found);
  };

  const choose = ({ name }: Suggestion) => {
    const element = input.current;
    if (!element || query === undefined) return;
    const end = element.selectionStart ?? 0;
    element.setRangeText(`${name} `, end - query.length, end, "end");
    element.focus();
    setQuery(undefined);
  };

  return {
    suggestions,
    index,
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
      else if (key === "Enter" && selected.name.toLowerCase() === query?.toLowerCase())
        return false;
      else if (key === "Enter" || key === "Tab") choose(selected);
      else return false;
      return true;
    },
  };
}
