import { useSyncExternalStore } from "react";
import { toast } from "@/components/ui/toast";
import { type PlaceName, places } from "@/lib/navigation";
import { followLinks, navigate, setAddressBar } from "@/lib/route";

/**
 * The components link to `/tasks` or `/tasks/<id>`, as in the app. Here, the first changes the page in the
 * window at the top, and the second opens a dialog, wherever somebody is on the website. Its own address
 * stays the same.
 */
const available = new Set<string>([
  "today",
  "inbox",
  "tasks",
  "projects",
  "goals",
  "meetings",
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
  "content",
] satisfies PlaceName[]);

interface Address {
  section: string;
  /** The page to return to when the dialog is closed. */
  place: string;
  recordId: string | undefined;
}

let address: Address = { section: "today", place: "/today", recordId: undefined };
const listeners = new Set<() => void>();

setAddressBar({
  read: () => address.place,
  write: (href) => {
    read(href);
    for (const listener of listeners) listener();
  },
});
// Loaded once for each piece, but only one of them is needed.
followLinks(true);

export const closeRecord = () => navigate(address.place);

function read(href: string) {
  const [path = "", query] = href.split("?");
  const [, section = "", page] = path.split("/");
  // What the app opens in a drawer is the same dialog here.
  const id = page ?? new URLSearchParams(query).get("beside");
  if (!available.has(section)) {
    const title = section in places ? places[section as PlaceName].title : "This";
    toast.add({ title: `${title} is only in the app itself, not on this website.` });
  } else if (id) address = { ...address, recordId: id };
  else address = { section, place: href, recordId: undefined };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useDemoAddress = () => useSyncExternalStore(subscribe, () => address);
