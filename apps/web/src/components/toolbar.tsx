import { type ReactNode, useLayoutEffect, useRef } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { t } from "@/lib/i18n";

/** Above every list: which part of it is shown on the left, and how it is narrowed down on the right. */
export const Toolbar = ({ children }: { children: ReactNode }) => (
  <search className="flex min-h-8 flex-wrap items-center gap-2 max-md:flex-nowrap">
    {children}
  </search>
);

interface ViewsProps {
  views: readonly { id: string; title: string }[];
  current: string;
  onChange: (id: string) => void;
}

/** Which part of a list is shown, or how. */
export function Views({ views, current, onChange }: ViewsProps) {
  const list = useRef<HTMLDivElement>(null);
  // Whoever comes from a link has to see where they are. Only sideways: the page stays where it is.
  useLayoutEffect(() => {
    const element = list.current;
    const chosen = element?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!element || !chosen) return;
    const show = () => {
      const [frame, tab] = [element.getBoundingClientRect(), chosen.getBoundingClientRect()];
      if (tab.left < frame.left) element.scrollLeft -= frame.left - tab.left;
      else if (tab.right > frame.right) element.scrollLeft += tab.right - frame.right;
    };
    show();
    // What is next to it can take away some of the room later on.
    const observer = new ResizeObserver(show);
    observer.observe(element);
    return () => observer.disconnect();
  }, [current]);
  return (
    // Where there is too little room, they can be moved sideways.
    <Tabs
      ref={list}
      value={current}
      onValueChange={(id) => onChange(String(id))}
      className="no-scrollbar min-w-0 overflow-x-auto"
    >
      <TabsList aria-label={t("View")} className="max-sm:*:px-1.5">
        {views.map(({ id, title }) => (
          <TabsTrigger key={id} value={id}>
            {title}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
