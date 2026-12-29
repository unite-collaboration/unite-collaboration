import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { places } from "./navigation";

/** Where the address is kept. The website has one of its own for the parts of the app it shows. */
export interface AddressBar {
  read: () => string;
  write: (href: string, isStep: boolean) => void;
}

let bar: AddressBar = {
  read: () => `${location.pathname}${location.search}`,
  write: (href, isStep) => {
    if (!isStep) return history.replaceState(history.state, "", href);
    const isSamePage = href.split("?")[0] === location.pathname;
    history.pushState({ isStep, step: Date.now() }, "", href);
    // Going back leads to where somebody was on the page before, and a new one starts at its top.
    if (!isSamePage) scrollTo(0, 0);
  },
};
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

/** Longer than anything in `motion.css` that plays when a page opens, and than the browser needs to scroll to where somebody was. */
const RETURN_MS = 500;
let returning: ReturnType<typeof setTimeout> | undefined;
let isByButton = false;

/** Whether somebody comes back with a swipe, which has already shown them the page as it was, see `motion.css`. */
function setReturning(isReturning: boolean) {
  clearTimeout(returning);
  document.documentElement.toggleAttribute("data-returning", isReturning);
  if (isReturning) returning = setTimeout(() => setReturning(false), RETURN_MS);
}

/** How far down somebody was on each page they can go back to. */
const positions = new Map<string | number, number>();
const stepNow = (): string | number => history.state?.step ?? location.pathname;
const keepPosition = () => positions.set(stepNow(), scrollY);

function onPopState(event: PopStateEvent) {
  // The app for iOS opens a page with an event of its own, see `Session.swift`. That page is new.
  setReturning(event.isTrusted && !isByButton);
  isByButton = false;
  if (!event.isTrusted) return tell();
  // iOS scrolls only once the page is there, and draws it for a moment without its header. So all of it happens at once.
  const position = positions.get(stepNow());
  flushSync(tell);
  if (position !== undefined) scrollTo({ top: position, behavior: "instant" });
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    addEventListener("popstate", onPopState);
    addEventListener("scroll", keepPosition, { passive: true });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    removeEventListener("popstate", onPopState);
    removeEventListener("scroll", keepPosition);
  };
}

/** What was after a `#` until December 2026 is still in texts, emails and bookmarks. */
const withoutHash = (href: string) => href.replace(/^\/?#\//, "/");

const addressNow = () => {
  const now = bar.read();
  return now === "/" ? "/today" : now;
};

/** The current page, such as `/documents/<id>`. Links are ordinary `<a href="/…">`, see `followLinks`. */
export const useRoute = () => useSyncExternalStore(subscribe, addressNow, () => "/today");

/** Goes to a page of the app. With `replace`, going back leads to where somebody was before this one. */
export function navigate(to: string, { replace = false } = {}) {
  const href = withoutHash(to);
  setReturning(false);
  bar.write(href, !replace && href !== bar.read());
  tell();
}

/** Goes back to where somebody came from. Says whether there is such a page: a link from outside has none. */
export function goBack() {
  if (!history.state?.isStep) return false;
  isByButton = true;
  history.back();
  return true;
}

/** Of a link on a page, what to go to without loading the app again. */
function pageOf(link: HTMLAnchorElement) {
  const { origin, pathname, search, hash } = new URL(link.href, location.href);
  if (origin !== location.origin) return undefined;
  const href = pathname === "/" && hash.startsWith("#/") ? withoutHash(hash) : pathname + search;
  const [, section = ""] = href.split(/[/?]/);
  return Object.hasOwn(places, section) ? href : undefined;
}

/** Makes links lead to pages of the app. `isOwnBar` is for where these pages have no real address. */
export function followLinks(isOwnBar = false) {
  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0) return;
    const isElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!isOwnBar && (isElsewhere || link.target || link.hasAttribute("download"))) return;
    // The editor decides itself what a click in a text does.
    if (link.closest(".bn-editor")) return;
    const href = pageOf(link);
    if (!href) return;
    event.preventDefault();
    navigate(href);
  });
}

/** Once, before anything is shown. */
export function startRouting() {
  const followOld = () => {
    if (location.hash.startsWith("#/")) navigate(location.hash, { replace: true });
  };
  followOld();
  addEventListener("hashchange", followOld);
  followLinks();
  // A notification leads to its page without losing what somebody is writing, see `push.js`.
  navigator.serviceWorker?.addEventListener("message", ({ data }) => {
    if (typeof data?.page === "string") navigate(data.page);
  });
}

export function setAddressBar(own: AddressBar) {
  bar = own;
}

const BESIDE = "beside";
const BESIDE_PANEL = "beside-panel";

/**
 * The parts of the address: `/tasks/<id>?who=me`. `beside` is a record that is open in the drawer, with
 * `besidePanel` as what is open of it. They are not part of `query`, so that links which keep the filter of a page do not
 * take them along.
 */
export function useAddress() {
  const [path = "", query = ""] = useRoute().split("?");
  const [, section, id] = path.split("/");
  const params = new URLSearchParams(query);
  const beside = params.get(BESIDE) ?? undefined;
  const besidePanel = params.get(BESIDE_PANEL) ?? "";
  params.delete(BESIDE);
  params.delete(BESIDE_PANEL);
  return {
    section,
    id: id || undefined,
    query: beside ? params.toString() : query,
    beside,
    besidePanel,
  };
}

/** Opens a record in the drawer on the right, on top of the page somebody is on. */
export function openBeside(id: string) {
  setQuery({ [BESIDE]: id, [BESIDE_PANEL]: "" });
}

export const closeBeside = () => setQuery({ [BESIDE]: "", [BESIDE_PANEL]: "" });

/** In the address as well, so that whoever follows a link and comes back finds the drawer as it was. */
export const showPanelBeside = (panel: string) => setQuery({ [BESIDE_PANEL]: panel });

/** Whether this is the page of a record, and not only a page it is open beside. */
export const isPageOf = (id: string) => (addressNow().split("?")[0] ?? "").endsWith(`/${id}`);

/** What the address says at this moment about `name`. */
export const queryNow = (name: string) =>
  new URLSearchParams(addressNow().split("?")[1] ?? "").get(name);

/** Changes what is after the question mark, and stays on the page. Empty values are left out. */
export function setQuery(changes: Record<string, string>) {
  const [path = "", query = ""] = addressNow().split("?");
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  // Not a step of its own: going back should leave the page, not undo a filter.
  navigate(params.size ? `${path}?${params}` : path, { replace: true });
}
