import type { LocalEntity } from "@unite/sync";
import { SearchIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { FieldError } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import { type Offer, useMakeAsset, useOffers } from "@/hooks/use-assets";
import { useEntity } from "@/hooks/use-sync";
import { previewInLibrary, previewOfRelease } from "@/lib/assets";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { SheetPicture } from "./asset-card";
import { Nothing } from "./nothing";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "./panel";
import { Views } from "./toolbar";

interface NewAssetProps {
  /** What it is made from. */
  aboutId?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A new asset begins with its template. Everything else is filled in from the record it is about. */
export function NewAsset({ aboutId, open, onOpenChange }: NewAssetProps) {
  const about = useEntity(aboutId);
  const make = useMakeAsset();
  const { run, busy, message } = useAction();
  const choose = (offer: Offer) =>
    run(async () => {
      const id = await make(offer, about);
      onOpenChange(false);
      navigate(hrefOf({ type: "asset", id }));
    });
  return (
    <Panel open={open} onOpenChange={onOpenChange}>
      <PanelContent className="data-[side=right]:sm:max-w-2xl" isTall>
        <PanelHeader>
          <PanelTitle>{t("New asset")}</PanelTitle>
          <PanelDescription className="truncate">
            {about ? t("From “{title}”", { title: titleOf(about) }) : t("Choose a template")}
          </PanelDescription>
        </PanelHeader>
        {message?.failed && <FieldError className="px-6 pb-3">{message.text}</FieldError>}
        {open && <TemplatePicker about={about} isBusy={busy} onChoose={choose} />}
      </PanelContent>
    </Panel>
  );
}

interface TemplatePickerProps {
  about: LocalEntity | undefined;
  /** Leaves out what is here already, to add something from the library. */
  onlyLibrary?: boolean;
  isBusy: boolean;
  onChoose: (offer: Offer) => Promise<unknown>;
}

const matches = ({ title, description }: Offer, words: string[]) => {
  const text = `${title} ${description}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

/** Everything that fits, by its picture: those of the workspace first, then the library. */
export function TemplatePicker({ about, onlyLibrary, isBusy, onChoose }: TemplatePickerProps) {
  const { here, more, isLoading } = useOffers(about, true);
  const [find, setFind] = useState("");
  const [design, setDesign] = useState("");
  const [chosen, setChosen] = useState<string>();
  const all = onlyLibrary ? more : [...here, ...more];
  const designs = [...new Set(all.map((offer) => offer.design).filter(Boolean))].toSorted();
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = (offer: Offer) =>
    matches(offer, words) &&
    (!design || offer.design === design) &&
    // What draws the invoice or the proposal itself is chosen there, at its PDF.
    (onlyLibrary || !offer.prints);
  const groups = [
    { title: t("In this workspace"), offers: onlyLibrary ? [] : here.filter(isWanted) },
    { title: t("Library"), offers: more.filter(isWanted) },
  ].filter(({ offers }) => offers.length > 0);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-6 pt-1 pb-3">
        {designs.length > 1 && (
          <Views
            views={[
              { id: "", title: t("All") },
              ...designs.map((each) => ({ id: each, title: each })),
            ]}
            current={design}
            onChange={setDesign}
          />
        )}
        <InputGroup className="h-8 min-w-40 flex-1">
          <InputGroupInput
            type="search"
            aria-label={t("Search templates")}
            placeholder={t("Search templates")}
            value={find}
            onChange={({ target }) => setFind(target.value)}
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {groups.map(({ title, offers }) => (
          <section key={title} aria-label={title} className="flex flex-col gap-3">
            <h3 className="font-medium text-sm">{title}</h3>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
              {offers.map((offer) => (
                <li key={offer.key} className="min-w-0">
                  <OfferCard
                    offer={offer}
                    isBusy={isBusy && chosen === offer.key}
                    onChoose={() => {
                      if (isBusy) return;
                      setChosen(offer.key);
                      void onChoose(offer);
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!groups.length &&
          (isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <Nothing icon={SearchXIcon} title={t("Nothing found")} />
          ))}
      </div>
    </>
  );
}

interface OfferCardProps {
  offer: Offer;
  isBusy: boolean;
  onChoose: () => void;
}

const OfferCard = ({ offer, isBusy, onChoose }: OfferCardProps) => (
  <button
    type="button"
    title={offer.description}
    aria-busy={isBusy}
    onClick={onChoose}
    className="group flex w-full flex-col gap-1.5 rounded-2xl text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
  >
    <span className="relative w-full">
      <SheetPicture
        src={
          "template" in offer
            ? previewOfRelease(offer.template.data.release)
            : previewInLibrary(offer.entry)
        }
        className="lifts"
      />
      {isBusy && (
        <span className="absolute inset-0 grid place-items-center rounded-2xl bg-background/60">
          <Spinner />
        </span>
      )}
    </span>
    <span className="flex flex-col px-1">
      <span className="font-medium group-hover:underline">{offer.title}</span>
      <span className="line-clamp-2 text-muted-foreground text-xs">{offer.description}</span>
    </span>
  </button>
);
