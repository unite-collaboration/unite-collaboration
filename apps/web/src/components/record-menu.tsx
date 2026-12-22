import type { LocalEntity } from "@unite/sync";
import { MoreHorizontalIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { sectionOf, titleOf, typeNames } from "../links";
import { useClient } from "../use-sync";

/** What is rarely needed, at the top right of every record. */
export function RecordMenu({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  const name = typeNames[entity.type].toLowerCase();

  async function remove() {
    const title = titleOf(entity);
    location.hash = `#/${sectionOf(entity.type) ?? "today"}`;
    await client.delete(entity.type, entity.id);
    toast.add({
      title: `“${title}” is in the trash`,
      actionProps: {
        children: "Open trash",
        onClick: () => {
          location.hash = "#/trash";
        },
      },
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label="More actions" />}
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={() => void remove()}>
            <Trash2Icon />
            Delete {name}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
