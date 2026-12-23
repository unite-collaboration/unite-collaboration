import type { Presence } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useEffect } from "react";
import { sectionOf } from "@/lib/links";
import { type PlaceName, places } from "@/lib/navigation";
import { useAddress } from "@/lib/route";
import { hasOpened, leaveField, useClient, usePresent } from "./use-sync";

const placeIn = (section: string | undefined): PlaceName =>
  section && section in places ? (section as PlaceName) : "today";

/** Tells others which part of the app is open here, for as long as somebody can see it. */
export function useWhereabouts() {
  const client = useClient();
  const { section, id } = useAddress();
  const place = placeIn(section);

  useEffect(() => client.setPlace(place), [client, place]);

  useEffect(() => {
    const look = () => client.setAway(document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [client]);

  // Another page: whatever somebody touched on the last one is not on screen any more.
  useEffect(() => letGo(client), [client, place, id]);

  useEffect(() => {
    const point = ({ target }: Event) => touch(client, target);
    // A click does not move the focus in every browser.
    document.addEventListener("pointerdown", point);
    document.addEventListener("focusin", point);
    return () => {
      document.removeEventListener("pointerdown", point);
      document.removeEventListener("focusin", point);
    };
  }, [client]);
}

/** The record in a list or on a board that somebody has picked, without opening it. */
let touched: string | undefined;

function letGo(client: SyncClient) {
  const { ownFocus } = client;
  if (touched && ownFocus?.entityId === touched && ownFocus.field === null) leaveField(client);
  touched = undefined;
}

/** Whoever picks a card, a row or its title is at that record, even before they open or edit it. */
function touch(client: SyncClient, target: EventTarget | null) {
  if (hasOpened() || !(target instanceof Element)) return;
  const id = target.closest<HTMLElement>("[data-record]")?.dataset.record;
  const type = id && client.get(id)?.type;
  if (!id || !type || !sectionOf(type)) return letGo(client);
  touched = id;
  // A field inside of it says more, and has said it already.
  if (client.ownFocus?.entityId !== id) {
    client.setFocus({ entityId: id, field: null, activity: "viewing" });
  }
}

/** Agents have no page open. They are where the record is that they work on. */
function placeOf(client: SyncClient, { place, focus }: Presence) {
  if (place) return place;
  const type = focus && client.get(focus.entityId)?.type;
  return type ? sectionOf(type) : undefined;
}

/** Who is in which part of the app, for the sidebar. */
export function usePeopleByPlace(): ReadonlyMap<string, Presence[]> {
  const client = useClient();
  const found = new Map<string, Presence[]>();
  for (const each of usePresent()) {
    const place = placeOf(client, each);
    if (place) found.set(place, [...(found.get(place) ?? []), each]);
  }
  return found;
}

/** A line of a proposal is written on the page of the proposal. */
function isAt(client: SyncClient, entityId: string | undefined, recordId: string) {
  if (entityId === recordId) return true;
  const entity = client.get(entityId ?? "");
  return entity?.type === "line_item" && readLink(entity, "proposalId") === recordId;
}

const readLink = ({ data }: LocalEntity, name: string) => (data as Record<string, unknown>)[name];

/**
 * Who has the same page open: the same record, or on a list everyone in that part of the app. An agent that
 * has only just come is shown everywhere, because it is nowhere in particular.
 */
export function usePeopleHere(recordId?: string): Presence[] {
  const client = useClient();
  const { section } = useAddress();
  const place = placeIn(section);
  return usePresent().filter((each) => {
    const { focus, actorId } = each;
    const isAgent = client.actors.find(({ id }) => id === actorId)?.kind === "agent";
    if (isAgent && !focus) return true;
    return recordId ? isAt(client, focus?.entityId, recordId) : placeOf(client, each) === place;
  });
}
