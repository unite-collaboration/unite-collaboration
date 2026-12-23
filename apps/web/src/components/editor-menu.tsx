import type { DefaultReactSuggestionItem, SuggestionMenuProps } from "@blocknote/react";
import { Fragment, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** What can be added to a text, looking like every other menu. The keyboard stays in the text. */
export function EditorMenu({
  items,
  selectedIndex,
  onItemClick,
}: SuggestionMenuProps<DefaultReactSuggestionItem>) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector(`#${idOf(selectedIndex)}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);
  if (!items.length) return null;
  return (
    <div
      ref={list}
      id="bn-suggestion-menu"
      role="listbox"
      className="max-h-80 w-64 overflow-y-auto rounded-2xl bg-popover p-1 text-popover-foreground text-sm shadow-2xl ring-1 ring-foreground/5"
    >
      {items.map((item, index) => (
        <Fragment key={`${item.group}:${item.title}:${item.subtext}`}>
          {item.group && item.group !== items[index - 1]?.group && (
            <div className="px-3 pt-2.5 pb-1.5 text-muted-foreground text-xs">{item.group}</div>
          )}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: the editor handles the keys */}
          <div
            id={idOf(index)}
            role="option"
            tabIndex={-1}
            aria-selected={index === selectedIndex}
            onClick={() => onItemClick?.(item)}
            className={cn(
              "flex cursor-default items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-accent/60 [&>svg]:shrink-0 [&>svg:not([class*=text-])]:text-muted-foreground",
              index === selectedIndex && "bg-accent text-accent-foreground hover:bg-accent",
            )}
          >
            {item.icon}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{item.title}</span>
              {item.subtext && (
                <span className="text-muted-foreground text-xs">{item.subtext}</span>
              )}
            </span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

/** The text says which one is chosen by this name. */
const idOf = (index: number | undefined) => `bn-suggestion-menu-item-${index}`;
