import { useEffect, useState } from "react";
import { hasTabsInApp, onTabInApp, tellTabs } from "@/lib/app";
import { t } from "@/lib/i18n";
import { hasTabs, type PlaceName, places, tabOf, tabs } from "@/lib/navigation";
import { navigate, useAddress, useRoute } from "@/lib/route";
import { searchFor } from "@/lib/search";
import { useTheme } from "@/lib/theme";
import { useFace } from "./use-face";
import { useIsPhone } from "./use-mobile";
import { useNews } from "./use-news";
import { useOwnActor } from "./use-own-actor";

const ON_TOP =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-over-tabs]';

/** Whether something is open on top of the page. It is at the end of the body then, outside of the page. */
function useIsCovered() {
  const [isCovered, setIsCovered] = useState(false);
  useEffect(() => {
    if (!hasTabsInApp()) return;
    const look = () =>
      setIsCovered(
        [...document.body.children].some(
          (each) => each.id !== "root" && (each.matches(ON_TOP) || each.querySelector(ON_TOP)),
        ),
      );
    const observer = new MutationObserver(look);
    observer.observe(document.body, { childList: true, subtree: true });
    look();
    return () => observer.disconnect();
  }, []);
  return isCovered;
}

const calmly = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";

/** Goes to a tab. Who is there already gets to its top, as in every app. */
export function openTab(place: PlaceName | "search", route: string) {
  // It has no page: it opens over whatever is there.
  if (place === "search") searchFor("");
  else if (route === `/${place}`) scrollTo({ top: 0, behavior: calmly() });
  else navigate(`/${place}`);
}

/**
 * The tabs at the bottom of a phone. The app for iOS shows them itself, in the look of the system, and is only told what is in
 * them. On anything larger there is the sidebar.
 */
export function useTabs() {
  const route = useRoute();
  const { section, id } = useAddress();
  const isPhone = useIsPhone();
  const news = useNews();
  const theme = useTheme();
  const isCovered = useIsCovered();
  const face = useFace(useOwnActor(), hasTabsInApp());
  const isShown = isPhone && hasTabs(section, id);
  const current = tabOf(section, id);
  const shown = tabs.map(({ place, symbol }) => ({
    place,
    symbol,
    title: places[place].title,
    icon: places[place].icon,
    // What is new for oneself is in the inbox.
    count: news[place === "profile" ? "inbox" : place] ?? 0,
  }));

  // As text, so that nothing is told twice.
  const state = JSON.stringify({
    tabs: shown.map(({ place, symbol, title, count }) => ({
      place,
      symbol,
      title,
      count,
      // The face alone says whose page it is.
      ...(place === "profile" && face && { image: face }),
    })),
    // Next to them, in a place of its own.
    search: t("Search"),
    current,
    isShown,
    isCovered,
    theme,
  });
  useEffect(() => tellTabs(state), [state]);
  useEffect(() => () => tellTabs(JSON.stringify({ isShown: false })), []);
  useEffect(() => onTabInApp((place) => openTab(place as PlaceName | "search", route)), [route]);

  return { tabs: shown, current, route, isShown: isShown && !hasTabsInApp() };
}
