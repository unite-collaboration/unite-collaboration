import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { t } from "@/lib/i18n";

/** Above every list: which part of it is shown on the left, and how it is narrowed down on the right. */
export const Toolbar = ({ children }: { children: ReactNode }) => (
  <search className="flex min-h-8 flex-wrap items-center gap-2">{children}</search>
);

interface ViewsProps {
  views: readonly { id: string; title: string }[];
  current: string;
  onChange: (id: string) => void;
}

/** Which part of a list is shown, or how. */
export const Views = ({ views, current, onChange }: ViewsProps) => (
  <Tabs value={current} onValueChange={(id) => onChange(String(id))}>
    <TabsList aria-label={t("View")} className="max-sm:*:px-1.5">
      {views.map(({ id, title }) => (
        <TabsTrigger key={id} value={id}>
          {title}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);
