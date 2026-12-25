import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MenuListProps {
  title?: string | undefined;
  children: ReactNode;
}

/** Ways to go on, as a page of a phone shows them: large enough for a finger, and in one frame. */
export const MenuList = ({ title, children }: MenuListProps) => (
  <section aria-label={title} className="flex flex-col gap-2">
    {title && <h2 className="px-4 text-muted-foreground text-sm">{title}</h2>}
    <ul className="flex flex-col divide-y overflow-hidden rounded-3xl border bg-card">
      {children}
    </ul>
  </section>
);

interface MenuEntryProps {
  icon: LucideIcon;
  title: string;
  /** Without one, it does something here. */
  href?: string;
  onClick?: () => void;
  isDestructive?: boolean;
  /** What there is to know before somebody goes there. */
  children?: ReactNode;
}

export function MenuEntry(props: MenuEntryProps) {
  const { icon: Icon, title, href, onClick, isDestructive, children } = props;
  const look = cn(
    "group/entry flex h-12 w-full items-center gap-3 px-4 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted active:bg-muted",
    isDestructive && "text-destructive",
  );
  const content = (
    <>
      <Icon className={cn("size-5", !isDestructive && "text-muted-foreground")} />
      <span className="flex-1 truncate">{title}</span>
      {children}
      {href && (
        <ChevronRightIcon className="size-4 text-muted-foreground transition-transform motion-safe:group-hover/entry:translate-x-0.5" />
      )}
    </>
  );
  return (
    <li>
      {href ? (
        <a href={href} className={look}>
          {content}
        </a>
      ) : (
        <button type="button" className={look} onClick={onClick}>
          {content}
        </button>
      )}
    </li>
  );
}
