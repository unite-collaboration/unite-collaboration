import { SearchIcon } from "lucide-react";
import { MenuEntry, MenuList } from "@/components/menu-list";
import { Page } from "@/components/page";
import { Circles } from "@/components/presence";
import { Button } from "@/components/ui/button";
import { usePeopleByPlace } from "@/hooks/use-presence";
import { t } from "@/lib/i18n";
import { places, restOfTabs } from "@/lib/navigation";
import { searchFor } from "@/lib/search";

/** Everything on a phone that has no tab of its own. */
export function ContentPage() {
  const people = usePeopleByPlace();
  return (
    <Page title={places.content.title} layout="narrow">
      <Button
        variant="secondary"
        size="lg"
        className="justify-start text-muted-foreground"
        onClick={() => searchFor("")}
      >
        <SearchIcon data-icon="inline-start" />
        {t("Search")}
      </Button>
      <nav aria-label={places.content.title} className="flex flex-col gap-6">
        {restOfTabs.map(({ label, places: names }) => (
          <MenuList key={label ?? ""} title={label}>
            {names.map((name) => (
              <MenuEntry key={name} {...places[name]} href={`/${name}`}>
                <Circles present={people.get(name) ?? []} max={2} />
              </MenuEntry>
            ))}
          </MenuList>
        ))}
      </nav>
    </Page>
  );
}
