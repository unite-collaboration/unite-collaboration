import type { EntityType } from "@unite/contracts";
import { Command } from "cmdk";
import { ListFilterIcon, SearchIcon, XIcon } from "lucide-react";
import { useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { t } from "@/lib/i18n";
import { sections } from "@/lib/links";
import { places } from "@/lib/navigation";

/** What a search can be narrowed down to, called and ordered as in the sidebar. */
const kinds = Object.entries(places).flatMap(([name, place]) =>
  name in sections ? [{ ...place, type: sections[name as keyof typeof sections] }] : [],
);

interface SearchFieldProps {
  text: string;
  onTextChange: (text: string) => void;
  /** Only this is looked for. */
  type: EntityType | undefined;
  onTypeChange: (type: EntityType | undefined) => void;
  onClose: () => void;
}

/** The field of the search, with what narrows it down and closes it at its end. */
export function SearchField({ text, onTextChange, type, onTypeChange, onClose }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const only = kinds.find((kind) => kind.type === type);
  return (
    <div data-slot="command-input-wrapper" className="p-1 pb-0">
      <InputGroup className="h-10 bg-input/30">
        <Command.Input
          ref={input}
          // The dialog itself would leave it to a finger to do that.
          autoFocus
          data-slot="command-input"
          className="w-full min-w-0 text-sm outline-hidden"
          placeholder={only ? t("Search") : t("Search in everything")}
          value={text}
          maxLength={500}
          onValueChange={onTextChange}
        />
        <InputGroupAddon>
          <SearchIcon className="size-4 shrink-0 opacity-50" />
        </InputGroupAddon>
        <InputGroupAddon
          align="inline-end"
          className="shrink-0 gap-1 pr-2"
          // Otherwise the list below would take the keys for itself.
          onKeyDown={(event) => event.key !== "Escape" && event.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <InputGroupButton
                  size={only ? "sm" : "icon-sm"}
                  variant={only ? "secondary" : "ghost"}
                  aria-label={only ? t("Only {place}", { place: only.title }) : t("Filter")}
                />
              }
            >
              {only ? <only.icon /> : <ListFilterIcon />}
              {only && <span className="max-w-28 truncate">{only.title}</span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-52" finalFocus={input}>
              <DropdownMenuRadioGroup
                value={type ?? ""}
                onValueChange={(next) => onTypeChange(next || undefined)}
              >
                <DropdownMenuRadioItem value="" closeOnClick>
                  <SearchIcon />
                  {t("Everything")}
                </DropdownMenuRadioItem>
                {kinds.map(({ type, title, icon: Icon }) => (
                  <DropdownMenuRadioItem key={type} value={type} closeOnClick>
                    <Icon />
                    {title}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <InputGroupButton size="icon-sm" aria-label={t("Close")} onClick={onClose}>
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
