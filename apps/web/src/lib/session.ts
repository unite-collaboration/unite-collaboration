import { type Actor, type Provider, signInPages } from "@unite/contracts";
import { request } from "./api";
import { forgetLanguage, t } from "./i18n";
import { forgetOpened } from "./opened";
import { forgetPush } from "./push";
import { askRecorder } from "./recorder";
import { navigate } from "./route";
import { setTheme } from "./theme";

const KEY = "unite:actor";
const ERASED_KEY = "unite:erased";
const PAGE_KEY = "unite:page";

/** Who used this device last. Lets the app start without a connection; it is not a credential. */
export function rememberedActor(): Actor | null {
  const stored = localStorage.getItem(KEY);
  return stored ? (JSON.parse(stored) as Actor) : null;
}

export function remember(actor: Actor): Actor {
  localStorage.setItem(KEY, JSON.stringify(actor));
  sessionStorage.removeItem(ERASED_KEY);
  return actor;
}

/** Where people can sign in here. */
export const loadProviders = async () =>
  (await request<{ providers: Provider[] }>("GET", "session/providers")).providers;
/** An ordinary link: the browser has to go to the provider and back. */
export const signInAt = ({ kind }: Provider) => `/api/session/${kind}`;
/** For whoever is signed in, to connect one more. */
export const connectAt = (provider: Provider) => `${signInAt(provider)}?allow=true`;

/** Remembers the page before the browser leaves it, such as one that an email led to. */
export function goToProvider() {
  const [, section] = location.pathname.split("/");
  if (section && !isEntrance(section)) {
    sessionStorage.setItem(PAGE_KEY, `${location.pathname}${location.search}`);
  }
}

/** After the provider. Goes on where somebody was, and takes the way there out of the history. */
export async function comeBack(): Promise<Actor> {
  const actor = remember(await request<Actor>("GET", "session"));
  // Not if somebody has gone on already.
  if (location.pathname.split("/")[1] !== signInPages.done) return actor;
  navigate(sessionStorage.getItem(PAGE_KEY) ?? "/today", { replace: true });
  sessionStorage.removeItem(PAGE_KEY);
  return actor;
}

const isEntrance = (section: string) =>
  section === signInPages.done || section === signInPages.failed;

/** Offline, the browser would stay signed in, so this fails instead. */
export async function signOut() {
  const response = await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
  if (!response?.ok) throw new Error(t("Signing out needs a connection to the server."));
}

/** After the copy on this device was removed. Loads the page again, so that nothing stays in memory. */
export async function leave(actorId: string) {
  await forgetPush().catch(() => {});
  // What was recorded, and the voices the app knows.
  await askRecorder("forget", {});
  // Another tab may have been faster, and somebody else may have signed in there.
  if (rememberedActor()?.id === actorId) localStorage.removeItem(KEY);
  forgetOpened();
  setTheme("system");
  forgetLanguage();
  // Whether the sidebar was open.
  // biome-ignore lint/suspicious/noDocumentCookie: the sidebar writes it the same way
  document.cookie = "sidebar_state=; path=/; max-age=0";
  sessionStorage.setItem(ERASED_KEY, "true");
  location.reload();
}

/** Whether the copy on this device was removed just now, and nobody has signed in since. */
export const wasErased = () => sessionStorage.getItem(ERASED_KEY) !== null;
