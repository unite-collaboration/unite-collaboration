import { PlusIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { AssetCard, TemplateCard } from "@/components/asset-card";
import { FilterField, FilterMenu } from "@/components/filter-menu";
import { FilterSelect } from "@/components/filter-select";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { AddTemplate } from "@/components/release-parts";
import { NewAsset } from "@/components/template-picker";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useList } from "@/hooks/use-sync";
import type { Asset, DesignSystem, Template } from "@/lib/assets";
import { locale, t } from "@/lib/i18n";
import { newNameOf, titleOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { navigate, setQuery, useAddress } from "@/lib/route";

type Kind = "asset" | "template" | "design_system";
const parts = [
  { id: "assets", type: "asset", title: places.assets.title },
  { id: "templates", type: "template", title: places.templates.title },
  { id: "designs", type: "design_system", title: places.designs.title },
] as const;

const purposes: Record<Kind, string> = {
  asset: t("PDFs made from your records: offers, decks, agendas, one-pagers."),
  template: t("What an asset can look like, and what can be said on it."),
  design_system: t("Fonts, colours and components that templates are made of."),
};

/** Everything that is made with templates, and next to it what it is made with. */
export function AssetsPage({ type }: { type: Kind }) {
  const { query } = useAddress();
  const asked = new URLSearchParams(query);
  const find = asked.get("find") ?? "";
  const only = asked.get("only") ?? "";
  const part = parts.find((each) => each.type === type) ?? parts[0];
  const all = useList(type) as readonly (Asset | Template | DesignSystem)[];
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = all.filter(
    (entity) =>
      words.every((word) => titleOf(entity).toLowerCase().includes(word)) &&
      (!only || belongsTo(entity, only)),
  );
  const entities = wanted.toSorted((a, b) =>
    type === "asset"
      ? b.createdAt.localeCompare(a.createdAt)
      : titleOf(a).localeCompare(titleOf(b), locale),
  );
  const filter = useOptions(type);
  const create = type === "asset" ? <NewAssetButton /> : <AddTemplate key={type} kind={type} />;
  const search = query && `?${query}`;
  return (
    <Page title={places.assets.title} actions={create}>
      <Toolbar>
        <Views views={parts} current={part.id} onChange={(id) => navigate(`/${id}`)} />
        {all.length > 0 && (
          <FilterMenu
            count={[only, find].filter(Boolean).length}
            onClear={() => setQuery({ only: "", find: "" })}
          >
            {filter && filter.options.length > 1 && (
              <FilterSelect
                {...filter}
                value={only}
                onChange={(next) => setQuery({ only: next })}
              />
            )}
            <FilterField label={t("Name")}>
              {(id) => (
                <InputGroup className="h-8 w-56">
                  <InputGroupInput
                    id={id}
                    type="search"
                    aria-label={t("Filter by name")}
                    placeholder={t("Filter by name")}
                    value={find}
                    onChange={(event) => setQuery({ find: event.target.value })}
                  />
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                </InputGroup>
              )}
            </FilterField>
          </FilterMenu>
        )}
      </Toolbar>
      {all.length === 0 ? (
        <Nothing
          icon={places[part.id].icon}
          title={t("{things}: nothing yet", { things: part.title })}
          action={create}
        >
          {purposes[type]}
        </Nothing>
      ) : entities.length === 0 ? (
        <Nothing icon={SearchXIcon} title={t("Nothing here")}>
          {t("Nothing in this list matches what you are looking for.")}
        </Nothing>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,45%),1fr))] gap-x-4 gap-y-6">
          {entities.map((entity) => (
            <li key={entity.id} className="min-w-0">
              {entity.type === "asset" ? (
                <AssetCard asset={entity as Asset} search={search} />
              ) : (
                <TemplateCard entity={entity as Template} search={search} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

const belongsTo = ({ data }: Asset | Template | DesignSystem, id: string) =>
  "templateId" in data
    ? data.templateId === id
    : "designSystemId" in data
      ? data.designSystemId === id
      : true;

/** Assets by their template, and templates by their design system. */
function useOptions(type: Kind) {
  const assets = useList("asset");
  const templates = useList("template");
  const designs = useList("design_system");
  if (type === "design_system") return undefined;
  const used = new Set(assets.map(({ data }) => data.templateId));
  const from = type === "asset" ? templates.filter(({ id }) => used.has(id)) : designs;
  return {
    label: type === "asset" ? t("Template") : t("Design system"),
    all: type === "asset" ? t("All templates") : t("All design systems"),
    options: from.map((each) => ({ value: each.id, label: titleOf(each) })),
  };
}

function NewAssetButton() {
  const [isOpen, setIsOpen] = useState(false);
  const title = newNameOf("asset");
  return (
    <>
      <Button size="sm" aria-label={title} onClick={() => setIsOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        <span className="max-sm:hidden">{title}</span>
        <span className="sm:hidden">{t("New")}</span>
      </Button>
      <NewAsset open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}
