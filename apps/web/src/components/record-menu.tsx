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
import { useRemove } from "@/hooks/use-remove";
import { sectionOf, titleOf, typeNames } from "@/lib/links";

/** What is rarely needed, at the top right of every record. */
export function RecordMenu({ entity }: { entity: LocalEntity }) {
  const removeIt = useRemove();
  const name = typeNames[entity.type].toLowerCase();

  async function remove() {
    location.hash = `#/${sectionOf(entity.type) ?? "today"}`;
    await removeIt(entity, `“${titleOf(entity)}” is in the trash`);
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
