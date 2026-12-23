import type { ComponentProps } from "react";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { type PlaceName, places, secondary } from "@/lib/navigation";

export function NavSecondary({
  current,
  ...props
}: ComponentProps<typeof SidebarGroup> & { current: PlaceName }) {
  return (
    <SidebarGroup {...props}>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0">
          {secondary.map((name) => {
            const { title, icon: Icon } = places[name];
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
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
