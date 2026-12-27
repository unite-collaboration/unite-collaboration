import type { EntityType, SearchHit } from "@unite/contracts";
import { useEffect, useState } from "react";
import { useClient } from "./use-sync";

const TYPING_MS = 150;

interface Found {
  matches: SearchHit[];
  offline: boolean;
}

/** What contains the words, and, a moment later, what is about something similar. */
export function useSearch(text: string, type?: EntityType) {
  const client = useClient();
  const [found, setFound] = useState<Found>();
  const [related, setRelated] = useState<SearchHit[]>([]);
  const query = text.trim();

  useEffect(() => {
    setRelated([]);
    if (!query) {
      setFound(undefined);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const result = await client.search(query, type);
      if (!active) return;
      setFound(result);
      // Takes longer, so it follows. Nobody should have to wait for it.
      const more = await client.related(query, type);
      if (!active) return;
      const known = new Set(result.matches.map(({ id }) => id));
      setRelated(more.related.filter(({ id }) => !known.has(id)));
    }, TYPING_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, query, type]);

  return { query, matches: found?.matches, offline: found?.offline ?? false, related };
}
