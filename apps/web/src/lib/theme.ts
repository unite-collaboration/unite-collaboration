import { useSyncExternalStore } from "react";

const KEY = "unite:theme";
/** `public/theme.js` listens to it. It has to be there before the app is. */
const CHANGED = "unite:theme";

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

const read = (): Theme => {
  const stored = localStorage.getItem(KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
};

/** What somebody chose for this device. */
export function setTheme(theme: Theme) {
  if (theme === "system") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, theme);
  dispatchEvent(new Event(CHANGED));
}

function onChoice(listener: () => void) {
  addEventListener("storage", listener);
  addEventListener(CHANGED, listener);
  return () => {
    removeEventListener("storage", listener);
    removeEventListener(CHANGED, listener);
  };
}

export const useTheme = () => useSyncExternalStore(onChoice, read);

const root = document.documentElement;

function onAppearance(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(root, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** What it comes down to. Only for what cannot be styled with theme colours. */
export const useIsDark = () =>
  useSyncExternalStore(onAppearance, () => root.classList.contains("dark"));
