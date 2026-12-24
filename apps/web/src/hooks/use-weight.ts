import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { isQuiet, lastMet } from "@/lib/contacts";
import { QUIET } from "@/lib/lists";
import { companiesBehind } from "@/lib/statements";
import { useClient, useList } from "./use-sync";
import { useToday } from "./use-today";

/** Draws something anew whenever anything changes that says which company wants which idea. */
export function useStatementsChange() {
  return [useList("reference"), useList("feedback"), useList("contact")] as const;
}

/**
 * What weighs more comes first in a list: for ideas, that is how many companies want them, and
 * for contacts nobody has met for long, how long that is.
 */
export function useWeight(
  type: EntityType,
  view: string,
): ((entity: LocalEntity) => number) | undefined {
  const client = useClient();
  useStatementsChange();
  const today = useToday();
  if (type === "idea") return ({ id }) => companiesBehind(client, id).length;
  if (type !== "contact" || view !== QUIET) return undefined;
  return ({ id }) => -Date.parse(lastMet(client, id, today) ?? today);
}

/** Draws something anew whenever somebody meets a contact. */
export function useMeetingsChange() {
  return [useList("attendee"), useList("meeting")] as const;
}

/** Of the contacts, only those nobody has met for long, if somebody asks for them. The longest ago comes first. */
export function useQuiet(
  type: EntityType,
  view: string,
  all: readonly LocalEntity[],
): readonly LocalEntity[] {
  const client = useClient();
  const [attendees, meetings] = useMeetingsChange();
  const today = useToday();
  const isAsked = type === "contact" && view === QUIET;
  return useMemo(
    () => (isAsked ? all.filter(({ id }) => isQuiet(client, id, today)) : all),
    [isAsked, all, client, today, attendees, meetings],
  );
}
