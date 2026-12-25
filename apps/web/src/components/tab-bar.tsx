import { useOwnActor } from "@/hooks/use-own-actor";
import { openTab, useTabs } from "@/hooks/use-tabs";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { NewCount } from "./new-count";
import { Person } from "./presence";

/** In place of the sidebar on a phone. `index.css` keeps the end of every page clear of it. */
export function TabBar() {
  const user = useOwnActor();
  const { tabs, current, route, isShown } = useTabs();
  if (!isShown) return null;
  return (
    <nav
      aria-label={t("Main")}
      data-slot="tab-bar"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.5rem))] md:hidden"
    >
      <ul className="glass pointer-events-auto grid w-full max-w-sm grid-cols-4 rounded-full p-1">
        {tabs.map(({ place, title, icon: Icon, count }) => {
          const isCurrent = place === current;
          return (
            <li key={place}>
              <a
                href={`/${place}`}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-full font-medium text-[0.6875rem] text-foreground/75 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  isCurrent && "bg-foreground/10 text-foreground",
                )}
                onClick={(event) => {
                  event.preventDefault();
                  openTab(place, route);
                }}
              >
                {place === "profile" && user ? (
                  // The face alone says whose page it is.
                  <>
                    <span
                      className={cn(
                        "rounded-full ring-foreground/80 transition-shadow",
                        isCurrent && "ring-2",
                      )}
                    >
                      <Person actor={user} size="default" />
                    </span>
                    <span className="sr-only">{title}</span>
                  </>
                ) : (
                  <>
                    <Icon className="size-5.5" strokeWidth={isCurrent ? 2.25 : 1.75} />
                    <span className="max-w-full truncate max-[22rem]:tracking-tighter">
                      {title}
                    </span>
                  </>
                )}
                {count > 0 && (
                  <NewCount
                    count={count}
                    className="absolute top-0.5 left-[calc(50%+0.625rem)] h-4.5"
                  />
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
