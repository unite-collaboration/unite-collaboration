import { useBlockNoteEditor } from "@blocknote/react";
import type { ShadCNComponents } from "@blocknote/shadcn";
import { type ComponentProps, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** The editor says where its menus go. Ours know that themselves. */
type Placed<P> = P & { container?: unknown };

/**
 * What is open outside of the editor still belongs to it. Otherwise, it would take the focus going there for
 * somebody leaving, and close everything.
 */
function useOwned() {
  const editor = useBlockNoteEditor();
  return useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      editor.registerPortalElement(element);
      return () => editor.unregisterPortalElement(element);
    },
    [editor],
  );
}

const MenuContent = ({
  container: _,
  side,
  ...props
}: Placed<ComponentProps<typeof DropdownMenuContent>>) => (
  // To the left of a block, it would be on top of the sidebar.
  <DropdownMenuContent
    {...props}
    ref={useOwned()}
    {...(side === "left" ? { side: "bottom", align: "start" } : { side })}
    className="w-auto"
  />
);

const SubContent = ({
  container: _,
  ...props
}: Placed<ComponentProps<typeof DropdownMenuSubContent>>) => (
  <DropdownMenuSubContent {...props} ref={useOwned()} />
);

const PopupContent = ({
  container: _,
  ...props
}: Placed<ComponentProps<typeof PopoverContent>>) => <PopoverContent {...props} ref={useOwned()} />;

const OptionsContent = ({
  container: _,
  ...props
}: Placed<ComponentProps<typeof SelectContent>>) => (
  <SelectContent align="start" {...props} ref={useOwned()} className="w-auto min-w-52 p-1" />
);

const HintContent = ({ container: _, ...props }: Placed<ComponentProps<typeof TooltipContent>>) => (
  <TooltipContent {...props} />
);

/** What the editor is made of: the same parts as everything else. */
export const editorParts = {
  Button: { Button },
  DropdownMenu: {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent: MenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent: SubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
  },
  Input: { Input },
  Popover: { Popover, PopoverContent: PopupContent, PopoverTrigger },
  Select: { Select, SelectContent: OptionsContent, SelectItem, SelectTrigger, SelectValue },
  Tooltip: { Tooltip, TooltipContent: HintContent, TooltipProvider, TooltipTrigger },
} as unknown as Partial<ShadCNComponents>;
