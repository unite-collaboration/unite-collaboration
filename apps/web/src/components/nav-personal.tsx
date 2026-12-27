import { SearchIcon } from "lucide-react";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { opensLink } from "@/lib/click";
import { foldedButton } from "@/lib/folded";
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

const item = "flex items-center";
const look = "size-9 justify-center";

/**
 * What is about this person, and the search: icons side by side above the content, on a Mac in one line with the
 * buttons of the window. They never move: what is open is marked, and named in the header beside it. All names appear under
 * the mouse. Folded, they are one below the other like everything else.
 */
export function NavPersonal({ current, news, onSearch }: NavPersonalProps) {
  const people = usePeopleByPlace();
  const { state, isMobile } = useSidebar();
  const isRow = isMobile || state === "expanded";
  const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";
  const nameOf = (title: string) => ({
    children: title,
    ...(isRow && { side: "bottom" as const }),
  });
  return (
    <nav aria-label={t("For you")}>
      <SidebarMenu className="flex-row items-center gap-0.75 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-start group-data-[collapsible=icon]:gap-0">
        {personal.map((name) => {
          const { title, icon: Icon } = places[name];
          const count = news[name] ?? 0;
          const isCurrent = name === current;
          return (
            <SidebarMenuItem key={name} className={item} {...opensLink}>
              <SidebarMenuButton
                className={cn(look, foldedButton)}
                tooltip={nameOf(title)}
                isActive={isCurrent}
                aria-current={isCurrent ? "page" : undefined}
                render={<a href={`/${name}`} />}
              >
                <Icon />
                <span className="sr-only">{title}</span>
              </SidebarMenuButton>
              <Circles
                present={people.get(name) ?? []}
                size="xs"
                max={1}
                canFollow
                className="absolute -right-0.5 bottom-1/2 -mb-5 cursor-pointer gap-1"
              />
              {count > 0 && (
                <NewCount
                  count={count}
                  className="pointer-events-none absolute top-1/2 -right-0.5 -mt-5 h-4 min-w-4 px-1 text-[11px]"
                />
              )}
            </SidebarMenuItem>
          );
        })}
        <SidebarMenuItem className={item}>
          <SidebarMenuButton
            className={cn(look, foldedButton)}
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
