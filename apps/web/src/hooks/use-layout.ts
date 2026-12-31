import type { LocalEntity } from "@unite/sync";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useAction } from "./use-action";
import { type Offer, useMakeAsset, useOffers } from "./use-assets";
import { useClient, useEntity, useList } from "./use-sync";

/** How the settings say that all of them look. */
const USUAL = "";

/**
 * What draws an invoice or a proposal. Usually what the settings say. For just this one, it can be another template: then there is
 * an asset about it, which knows what else is said on it.
 */
export function useLayout(entity: LocalEntity<"proposal" | "invoice">) {
  const { type, id } = entity;
  const client = useClient();
  const [settings] = useList("settings");
  const templates = useList("template");
  const make = useMakeAsset();
  const { run, busy, message } = useAction();
  const { here, more } = useOffers(entity as LocalEntity, true);
  const offers: Offer[] = [...here, ...more].filter(({ prints }) => prints === type);
  // The latest one counts, as on the server.
  const [asset] = useList("asset")
    .filter(
      ({ data }) =>
        data.aboutId === id &&
        templates.find((each) => each.id === data.templateId)?.data.prints === type,
    )
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const usual = useEntity(
    type === "invoice" ? settings?.data.invoiceTemplateId : settings?.data.proposalTemplateId,
    "template",
  );
  const name = ({ title, design }: Offer) => (design ? `${title} · ${design}` : title);
  const choose = (key: string) =>
    run(async () => {
      const offer = offers.find((each) => each.key === key);
      if (offer) await make(offer, entity as LocalEntity);
      if (asset) await client.delete("asset", asset.id);
    });
  return {
    asset,
    current: asset?.data.templateId ?? USUAL,
    options: [
      {
        value: USUAL,
        label: usual ? t("Standard: {title}", { title: titleOf(usual) }) : t("Standard"),
      },
      ...offers.map((offer) => ({ value: offer.key, label: name(offer) })),
    ],
    choose,
    isBusy: busy,
    problem: message?.failed ? message.text : undefined,
    /** Changes with everything that decides how it looks. */
    version: [asset, usual].map((each) => each && `${each.id}:${each.version}`).join(),
  };
}

export type Layout = ReturnType<typeof useLayout>;
