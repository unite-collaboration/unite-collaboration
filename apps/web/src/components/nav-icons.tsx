import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { type PlaceName, places } from "@/lib/navigation";
import { NewCount } from "./new-count";
import { Circles } from "./presence";

interface NavIconsProps {
  /** Tells people who cannot see it what these places have in common. */
  label: string;
  names: readonly PlaceName[];
  current: PlaceName;
  /** How much is new somewhere. */
  news?: Partial<Record<PlaceName, number>>;
}

/**
 * Places that are not part of the content, as icons in one row, so that they stand apart from it. Their names appear under the
 * mouse. Folded, they are one below the other like everything else.
 */
export function NavIcons({ label, names, current, news = {} }: NavIconsProps) {
  const people = usePeopleByPlace();
  const { state, isMobile } = useSidebar();
  const isRow = isMobile || state === "expanded";
  return (
    <nav aria-label={label}>
      <SidebarMenu className="flex-row gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-0">
        {names.map((name) => {
          const { title, icon: Icon } = places[name];
          const count = news[name] ?? 0;
          return (
            <SidebarMenuItem key={name} className="flex-1" {...opensLink}>
              <SidebarMenuButton
                className="justify-center"
                tooltip={{
                  children: title,
                  hidden: false,
                  ...(isRow && { side: "bottom" }),
                }}
                isActive={name === current}
                aria-current={name === current ? "page" : undefined}
                render={<a href={`/${name}`} />}
              >
                <Icon />
                <span className="sr-only">{title}</span>
              </SidebarMenuButton>
              <Circles
                present={people.get(name) ?? []}
                size="xs"
                max={1}
                className="absolute top-0 right-[calc(50%+6px)] cursor-pointer gap-1 group-data-[collapsible=icon]:-top-0.5 group-data-[collapsible=icon]:-right-1"
              />
              {count > 0 && (
                <>
                  <NewCount
                    count={count}
                    className="pointer-events-none absolute top-0 left-[calc(50%+3px)] h-4 min-w-4 px-1 text-[11px] group-data-[collapsible=icon]:hidden"
                  />
                  {/* Folded, there is only room for a dot. Whoever is there has the corner above. */}
                  <span className="pointer-events-none absolute right-1.5 bottom-1.5 hidden size-2 rounded-full bg-news ring-2 ring-sidebar group-data-[collapsible=icon]:block">
                    <span className="sr-only">
                      {count} {t("new")}
                    </span>
                  </span>
                </>
              )}
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </nav>
  );
}
