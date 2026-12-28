import { useSyncExternalStore } from "react";
import { places } from "@/lib/navigation";
import { followLinks, navigate, setAddressBar } from "@/lib/route";
import { demo } from "../links";

/**
 * For parts of the app between the words of the website. They link to `/tasks` or `/tasks/<id>`, as in the app: here, a
 * record opens in a dialog, and a page in the whole app, see `whole.tsx`. The address of the website stays the same.
 */
const HERE = "/website";
let recordId: string | undefined;
const listeners = new Set<() => void>();

setAddressBar({
  read: () => HERE,
  write: (href) => {
    const [path = "", query] = href.split("?");
    const [, section = "", page] = path.split("/");
    const id = page ?? new URLSearchParams(query).get("beside") ?? undefined;
    // These are not about a record, although something follows them.
    const isRecord = id && !["settings", "messages", "inbox"].includes(section);
    if (!isRecord && Object.hasOwn(places, section)) return location.assign(demo(href));
    recordId = isRecord ? id : undefined;
    for (const listener of listeners) listener();
  },
});
// Loaded once for each piece, but only one of them is needed.
followLinks(true);

export const closeRecord = () => navigate(HERE);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useOpenRecord = () => useSyncExternalStore(subscribe, () => recordId);
