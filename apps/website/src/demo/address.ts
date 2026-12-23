import { useSyncExternalStore } from "react";
import { toast } from "@/components/ui/toast";
import { type PlaceName, places } from "@/lib/navigation";

/**
 * The components link to `#/tasks` or `#/tasks/<id>`, as in the app. Here, the first changes the page in the
 * window at the top, and the second opens a dialog, wherever somebody is on the website. Other
 * anchors have nothing to do with it.
 */
const available = new Set<string>([
  "today",
  "inbox",
  "tasks",
  "projects",
  "goals",
  "meetings",
  "decisions",
  "documents",
  "ideas",
  "feedback",
  "companies",
  "contacts",
  "opportunities",
  "proposals",
  "liquidity",
  "payments",
  "recurring-payments",
] satisfies PlaceName[]);

interface Address {
  section: string;
  /** The page to return to when the dialog is closed. */
  place: string;
  recordId: string | undefined;
}

let address: Address = { section: "today", place: "#/today", recordId: undefined };

function go(hash: string) {
  history.replaceState(null, "", hash);
  dispatchEvent(new HashChangeEvent("hashchange"));
}

export const closeRecord = () => go(address.place);

function read() {
  const { hash } = location;
  if (!hash.startsWith("#/")) return;
  const [path = "", query] = hash.split("?");
  const [, section = "", page] = path.split("/");
  // What the app opens in a drawer is the same dialog here.
  const id = page ?? new URLSearchParams(query).get("beside");
  if (!available.has(section)) {
    const title = section in places ? places[section as PlaceName].title : "This";
    toast.add({ title: `${title} is only in the app itself, not on this website.` });
    go(address.place);
  } else if (id) address = { ...address, recordId: id };
  else address = { section, place: hash, recordId: undefined };
}

const listeners = new Set<() => void>();
addEventListener("hashchange", () => {
  read();
  for (const listener of listeners) listener();
});
read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useDemoAddress = () => useSyncExternalStore(subscribe, () => address);
