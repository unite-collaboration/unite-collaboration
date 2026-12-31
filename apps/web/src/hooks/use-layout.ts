import type { LocalEntity } from "@unite/sync";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useAction } from "./use-action";
import { type Offer, useMakeAsset, useOffers } from "./use-assets";
import { useClient, useEntity, useList } from "./use-sync";

/** How the settings say that all of them look. */
const USUAL = "";

/**
 * What the PDF of an invoice or a proposal looks like. Usually the way the settings say. For just this one, it can be any asset
 * about it that draws it, or a new one. The others stay what they are: something else about the same record.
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
  const { layoutId } = entity.data;
  const own = useList("asset").filter(
    ({ data }) =>
      data.aboutId === id &&
      // What is final does not follow the record any more.
      data.status === "draft" &&
      templates.find((each) => each.id === data.templateId)?.data.prints === type,
  );
  const asset = own.find((each) => each.id === layoutId);
  const usual = useEntity(
    type === "invoice" ? settings?.data.invoiceTemplateId : settings?.data.proposalTemplateId,
    "template",
  );
  const name = ({ title, design }: Offer) => (design ? `${title} · ${design}` : title);
  const choose = (key: string) =>
    run(async () => {
      const offer = offers.find((each) => each.key === key);
      const next = offer ? await make(offer, entity as LocalEntity) : key || null;
      await client.update(type, id, { layoutId: next });
    });
  return {
    asset,
    current: asset?.id ?? USUAL,
    options: [
      {
        value: USUAL,
        label: usual ? t("Standard: {title}", { title: titleOf(usual) }) : t("Standard"),
      },
      // What is about it already comes first.
      ...own.map((each) => ({ value: each.id, label: titleOf(each) })),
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
