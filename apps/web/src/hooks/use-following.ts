import type { Presence } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hrefOf, sectionOf } from "@/lib/links";
import { navigate, useAddress } from "@/lib/route";
import { useClient, usePresent } from "./use-sync";

/** Whom this person follows through the app. */
let followed: string | undefined;
const listeners = new Set<() => void>();

export function follow(actorId: string | undefined) {
  followed = actorId;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Somebody opens a page in several steps: first they leave the one before. */
const SETTLE_MS = 150;
/** What must not go away without being asked. */
const WINDOW = "[role='dialog'], [role='alertdialog'], [role='menu']";

/** The page somebody has open, or undefined if nobody can say, such as for a record only they can see. */
function pageOf(client: SyncClient, { focus, place }: Presence) {
  // Agents have no page open. They are where the record is that they work on.
  const isOpen = focus && (focus.isOpen || place === null);
  const at = isOpen ? client.get(focus.entityId) : undefined;
  const proposalId =
    at?.type === "line_item" ? (at as LocalEntity<"line_item">).data.proposalId : undefined;
  const record = proposalId ? client.get(proposalId) : at;
  if (record && sectionOf(record.type)) return hrefOf(record);
  return place ? `/${place}` : undefined;
}

/**
 * Goes wherever the other person goes, until this one goes somewhere else. Nobody is taken away from what they are writing: then it
 * ends, too.
 */
export function useFollowing() {
  const client = useClient();
  const actorId = useSyncExternalStore(subscribe, () => followed);
  const { section = "", id } = useAddress();
  const path = `/${section}${id ? `/${id}` : ""}`;
  const present = usePresent().filter((each) => each.actorId === actorId);
  /** Where each of their windows was. The one they do something in counts. */
  const seen = useRef(new Map<string, string>());
  /** Where they have led this person. */
  const [led, setLed] = useState<string>();
  const pages = present.flatMap((each) => {
    const page = pageOf(client, each);
    return page ? [[each.sessionId, page] as const] : [];
  });
  const key = JSON.stringify(pages);

  useEffect(() => {
    if (!actorId) {
      seen.current.clear();
      setLed(undefined);
      return;
    }
    const timer = setTimeout(() => {
      const known = JSON.parse(key) as [string, string][];
      const moved = known.filter(([window, page]) => seen.current.get(window) !== page).at(-1);
      seen.current = new Map(known);
      if (!moved) return;
      const isBusy =
        client.ownFocus?.activity === "editing" || document.querySelector(WINDOW) !== null;
      if (isBusy) return follow(undefined);
      setLed(moved[1]);
      navigate(moved[1]);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [client, actorId, key]);

  // This person has gone somewhere else.
  const before = useRef(path);
  useEffect(() => {
    const hasMoved = before.current !== path;
    before.current = path;
    if (hasMoved && led !== undefined && path !== led) follow(undefined);
  }, [path, led]);

  useEffect(() => {
    if (!actorId) return;
    const onKey = ({ key: pressed, defaultPrevented }: KeyboardEvent) => {
      if (pressed === "Escape" && !defaultPrevented && !document.querySelector(WINDOW)) {
        follow(undefined);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [actorId]);

  return { actorId, isHere: pages.length > 0 };
}
