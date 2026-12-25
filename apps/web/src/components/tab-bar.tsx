import { SearchIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useOwnActor } from "@/hooks/use-own-actor";
import { useTabNames } from "@/hooks/use-tab-names";
import { openTab, useTabs } from "@/hooks/use-tabs";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { NewCount } from "./new-count";
import { Person } from "./presence";

const look =
  "relative flex h-12 items-center justify-center rounded-full text-foreground outline-none transition-colors [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * In place of the sidebar on a phone. The search comes last, and opens over the page. Its name appears above a tab as long as a finger is on it.
 * `index.css` keeps the end of every page clear of all this.
 */
export function TabBar() {
  const user = useOwnActor();
  const { tabs, current, route, isShown } = useTabs();
  const { named, held, handlers } = useTabNames();
  if (!isShown) return null;
  return (
    <div
      data-slot="tab-bar"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.5rem))] md:hidden"
      {...handlers}
    >
      <nav
        aria-label={t("Main")}
        className="glass pointer-events-auto w-full max-w-sm touch-none select-none rounded-full p-1"
      >
        <ul className="grid grid-cols-5">
          {tabs.map(({ place, title, icon: Icon, count }) => {
            const isCurrent = place === current;
            return (
              <li key={place}>
                <a
                  href={`/${place}`}
                  data-tab={place}
                  draggable={false}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(look, (held ? held === place : isCurrent) && "bg-foreground/10")}
                  onClick={(event) => {
                    event.preventDefault();
                    openTab(place, route);
                  }}
                >
                  {place === "profile" && user ? (
                    <span
                      className={cn(
                        "rounded-full ring-foreground/80 transition-shadow",
                        isCurrent && "ring-2",
                      )}
                    >
                      <Person actor={user} size="default" />
                    </span>
                  ) : (
                    <Icon className="size-6" fill={isCurrent ? "currentColor" : "none"} />
                  )}
                  <span className="sr-only">{title}</span>
                  {count > 0 && (
                    <NewCount
                      count={count}
                      // As large as on every phone, or it would cover the next tab.
                      className="absolute top-0.5 left-[calc(50%+8px)] h-[18px] min-w-[18px] px-[5px] text-[11px]"
                    />
                  )}
                  {named === place && <Name>{title}</Name>}
                </a>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              data-tab="search"
              aria-label={t("Search")}
              className={cn(look, "w-full", held === "search" && "bg-foreground/10")}
              onClick={() => openTab("search", route)}
            >
              <SearchIcon className="size-6" />
              {named === "search" && <Name>{t("Search")}</Name>}
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

/** Above the finger, in the look of a tooltip. */
const Name = ({ children }: { children: ReactNode }) => (
  <span
    aria-hidden="true"
    className="fade-in-0 zoom-in-90 slide-in-from-bottom-2 pointer-events-none absolute bottom-full left-1/2 mb-3 -translate-x-1/2 animate-in whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 font-medium text-background text-sm"
  >
    {children}
  </span>
);
