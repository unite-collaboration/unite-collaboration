import { ChevronRightIcon, SearchIcon } from "lucide-react";
import { Page } from "@/components/page";
import { Circles } from "@/components/presence";
import { Button } from "@/components/ui/button";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { t } from "@/lib/i18n";
import { places, restOfTabs } from "@/lib/navigation";
import { searchFor } from "@/lib/search";

/** Everything on a phone that has no tab of its own. */
export function MorePage() {
  const people = usePeopleByPlace();
  return (
    <Page title={places.more.title} layout="narrow">
      <Button
        variant="secondary"
        size="lg"
        className="justify-start text-muted-foreground"
        onClick={() => searchFor("")}
      >
        <SearchIcon data-icon="inline-start" />
        {t("Search")}
      </Button>
      <nav aria-label={places.more.title} className="flex flex-col gap-6">
        {restOfTabs.map(({ label, places: names }) => (
          <section key={label ?? ""} aria-label={label} className="flex flex-col gap-2">
            {label && <h2 className="px-4 text-muted-foreground text-sm">{label}</h2>}
            <ul className="flex flex-col divide-y overflow-hidden rounded-3xl border bg-card">
              {names.map((name) => {
                const { title, icon: Icon } = places[name];
                return (
                  <li key={name}>
                    <a
                      href={`/${name}`}
                      className="flex h-12 items-center gap-3 px-4 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted active:bg-muted"
                    >
                      <Icon className="size-5 text-muted-foreground" />
                      <span className="flex-1 truncate">{title}</span>
                      <Circles present={people.get(name) ?? []} max={2} />
                      <ChevronRightIcon className="size-4 text-muted-foreground" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    </Page>
  );
}
