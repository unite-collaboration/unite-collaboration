import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { navigation, type PlaceName, places } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NewCount } from "./new-count";
import { Circles } from "./presence";

interface NavMainProps {
  current: PlaceName;
  /** How much is new somewhere. */
  news: Partial<Record<PlaceName, number>>;
}

export function NavMain({ current, news }: NavMainProps) {
  const people = usePeopleByPlace();
  return (
    <nav aria-label={t("Main")}>
      {navigation.map(({ label, places: names }) => (
        <SidebarGroup key={label ?? ""} className="py-1">
          {label && (
            // Low enough for everything to fit on a small laptop.
            <SidebarGroupLabel className="h-6 group-data-[collapsible=icon]:-mt-6">
              {label}
            </SidebarGroupLabel>
          )}
          <SidebarMenu className="gap-0">
            {names.map((name) => {
              const { title, icon: Icon } = places[name];
              const count = news[name] ?? 0;
              return (
                // Also a click on whoever is there.
                <SidebarMenuItem key={name} {...opensLink}>
                  <SidebarMenuButton
                    size="sm"
                    className="text-sm"
                    tooltip={title}
                    isActive={name === current}
                    aria-current={name === current ? "page" : undefined}
                    render={<a href={`/${name}`} />}
                  >
                    <Icon />
                    <span>{title}</span>
                  </SidebarMenuButton>
                  <Circles
                    present={people.get(name) ?? []}
                    max={1}
                    className={cn(
                      "absolute top-1.75 right-2 cursor-pointer group-data-[collapsible=icon]:hidden",
                      count > 0 && "right-9",
                    )}
                  />
                  <Circles
                    present={people.get(name) ?? []}
                    size="xs"
                    max={1}
                    className="absolute -top-0.5 -right-1 hidden cursor-pointer gap-1 group-data-[collapsible=icon]:inline-flex"
                  />
                  {count > 0 && (
                    <>
                      <SidebarMenuBadge className="right-2 top-1.5! px-0">
                        <NewCount count={count} />
                      </SidebarMenuBadge>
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
        </SidebarGroup>
      ))}
    </nav>
  );
}
