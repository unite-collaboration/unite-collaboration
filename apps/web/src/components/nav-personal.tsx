import { SearchIcon } from "lucide-react";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { type PlaceName, personal, places } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NewCount } from "./new-count";
import { Circles } from "./presence";

interface NavPersonalProps {
  current: PlaceName;
  /** How much is new somewhere. */
  news: Partial<Record<PlaceName, number>>;
  onSearch: () => void;
}

const look = "h-9 w-auto min-w-9 justify-center gap-0 px-2.5";

/**
 * What is about this person, and the search: icons in one row above the content. The one that is open unfolds and says its
 * name, the names of the others appear under the mouse. Folded, they are one below the other like everything else.
 */
export function NavPersonal({ current, news, onSearch }: NavPersonalProps) {
  const people = usePeopleByPlace();
  const { state, isMobile } = useSidebar();
  const isRow = isMobile || state === "expanded";
  const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";
  const nameOf = (title: string, isHidden = false) => ({
    children: title,
    hidden: isHidden,
    ...(isRow && { side: "bottom" as const }),
  });
  return (
    <nav aria-label={t("For you")}>
      <SidebarMenu className="flex-row gap-0.5 group-data-[collapsible=icon]:flex-col">
        {personal.map((name) => {
          const { title, icon: Icon } = places[name];
          const count = news[name] ?? 0;
          const isCurrent = name === current;
          return (
            <SidebarMenuItem key={name} {...opensLink}>
              <SidebarMenuButton
                className={look}
                tooltip={nameOf(title, isRow && isCurrent)}
                isActive={isCurrent}
                aria-current={isCurrent ? "page" : undefined}
                render={<a href={`/${name}`} />}
              >
                <Icon />
                <span
                  className={cn(
                    "grid duration-200 motion-safe:transition-[grid-template-columns]",
                    isRow && isCurrent ? "grid-cols-[1fr]" : "grid-cols-[0fr]",
                  )}
                >
                  <span className="overflow-hidden whitespace-nowrap">
                    <span className="pl-2">{title}</span>
                  </span>
                </span>
              </SidebarMenuButton>
              <Circles
                present={people.get(name) ?? []}
                size="xs"
                max={1}
                className="absolute -right-0.5 -bottom-0.5 cursor-pointer gap-1"
              />
              {count > 0 && (
                <NewCount
                  count={count}
                  className="pointer-events-none absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 text-[11px]"
                />
              )}
            </SidebarMenuItem>
          );
        })}
        <SidebarMenuItem className="ml-auto group-data-[collapsible=icon]:order-first group-data-[collapsible=icon]:ml-0">
          <SidebarMenuButton
            className={look}
            tooltip={nameOf(`${t("Search")} ${shortcut}`)}
            aria-label={t("Search")}
            onClick={onSearch}
          >
            <SearchIcon />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </nav>
  );
}
