import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { navigation, type PlaceName, places } from "@/lib/navigation";

interface NavMainProps {
  current: PlaceName;
  /** How much is new somewhere. */
  news: Partial<Record<PlaceName, number>>;
}

export function NavMain({ current, news }: NavMainProps) {
  return (
    <nav aria-label="Main">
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
                <SidebarMenuItem key={name}>
                  <SidebarMenuButton
                    size="sm"
                    className="text-sm"
                    tooltip={title}
                    isActive={name === current}
                    aria-current={name === current ? "page" : undefined}
                    render={<a href={`#/${name}`} />}
                  >
                    <Icon />
                    <span>{title}</span>
                  </SidebarMenuButton>
                  {count > 0 && (
                    <SidebarMenuBadge>
                      {count}
                      <span className="sr-only"> new</span>
                    </SidebarMenuBadge>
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
