import { ChevronRightIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useFoldedGroups } from "@/hooks/use-folded-groups";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { opensLink } from "@/lib/click";
import { foldedButton } from "@/lib/folded";
import { t } from "@/lib/i18n";
import { navigation, type PlaceName, places } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Circles } from "./presence";

/** The content of the workspace. What else there is are icons above it, and the menu below, see `NavPersonal`. */
export function NavMain({ current }: { current: PlaceName }) {
  const people = usePeopleByPlace();
  const { state, isMobile } = useSidebar();
  // Folded, there are only icons, and nothing to open a group with.
  const hasLabels = isMobile || state === "expanded";
  const { folded, setFolded } = useFoldedGroups();
  return (
    <nav aria-label={t("Main")}>
      {navigation.map(({ label, places: names }) => (
        <Collapsible
          key={label}
          open={!hasLabels || !folded.includes(names[0] ?? "")}
          onOpenChange={(isOpen) => setFolded(names[0] ?? "", !isOpen)}
          render={<SidebarGroup className="py-1" />}
        >
          {/* Low enough for everything to fit on a small laptop. */}
          <SidebarGroupLabel
            className="group/label h-6 w-full cursor-pointer hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:-mt-6"
            render={<CollapsibleTrigger />}
          >
            {label}
            <ChevronRightIcon className="ml-1 size-3! opacity-0 transition group-hover/label:opacity-100 group-focus-visible/label:opacity-100 group-aria-expanded/label:rotate-90 group-aria-[expanded=false]/label:opacity-100" />
          </SidebarGroupLabel>
          <CollapsibleContent render={<SidebarMenu className="gap-0" />}>
            {names.map((name) => {
              const { title, icon: Icon } = places[name];
              return (
                // Also a click beside the name.
                <SidebarMenuItem key={name} {...opensLink}>
                  <SidebarMenuButton
                    size="sm"
                    className={cn("text-sm", foldedButton)}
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
                    canFollow
                    className="absolute top-1.75 right-2 cursor-pointer group-data-[collapsible=icon]:hidden"
                  />
                  <Circles
                    present={people.get(name) ?? []}
                    size="xs"
                    max={1}
                    canFollow
                    className="absolute -top-0.5 -right-1 hidden cursor-pointer gap-1 group-data-[collapsible=icon]:inline-flex"
                  />
                </SidebarMenuItem>
              );
            })}
          </CollapsibleContent>
        </Collapsible>
      ))}
    </nav>
  );
}
