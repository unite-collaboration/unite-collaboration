import type { SyncClient } from "@unite/sync";
import { toast } from "@/components/ui/toast";
import { offerUndo } from "@/hooks/use-undo";
import { request } from "./api";
import { type Asset, pdfOfAsset } from "./assets";
import { t } from "./i18n";
import { hrefOf, titleOf } from "./links";
import { navigate } from "./route";

/* What people do with an asset, wherever they see it. */

/** Resolves once the server has everything that was written here. */
export async function allSaved(client: SyncClient) {
  const until = Date.now() + 10_000;
  while (client.pendingCount > 0) {
    if (Date.now() > until) throw new Error(t("The server cannot be reached right now."));
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** The PDF of an invoice or a proposal is kept when that is sent. And before an invoice is issued, it is none. */
export function canBeFinal(client: SyncClient, { id, data }: Asset): boolean {
  if (data.status === "final") return false;
  const about = data.aboutId ? client.get(data.aboutId)?.data : undefined;
  if (!about || !("layoutId" in about)) return true;
  if (about.layoutId === id) return false;
  const template = data.templateId ? client.get(data.templateId)?.data : undefined;
  const isInvoice = !!template && "prints" in template && template.prints === "invoice";
  return !(isInvoice && about.status === "draft");
}

/** From then on, it stays the way it is. */
export async function finalize(client: SyncClient, asset: Asset) {
  try {
    await allSaved(client);
    await request("POST", `assets/${asset.id}/final`);
    offerUndo(t("“{title}” is final", { title: titleOf(asset) }), () => markAsDraft(client, asset));
  } catch (error) {
    toast.add({ type: "error", title: (error as Error).message });
  }
}

export const markAsDraft = (client: SyncClient, { id }: Asset) =>
  void client.update("asset", id, { status: "draft" });

/** Whoever saves a PDF mostly passes it on right away, and wants to know later what it was. */
export function askWhetherFinal(client: SyncClient, asset: Asset) {
  if (!canBeFinal(client, asset)) return;
  const note = toast.add({
    title: t("Are you passing it on?"),
    actionProps: {
      children: t("Finalize"),
      onClick: () => {
        toast.close(note);
        void finalize(client, asset);
      },
    },
  });
}

export function savePdf(client: SyncClient, asset: Asset) {
  window.open(pdfOfAsset(asset.id), "_blank", "noopener");
  askWhetherFinal(client, asset);
}

/** Another one that can be changed: a variant of a draft, or what comes after the one that is final. */
export async function duplicateAsset(client: SyncClient, asset: Asset) {
  const { templateId, aboutId, config, templateRelease, designRelease } = asset.data;
  if (!templateId) return;
  const title = nextTitle(
    titleOf(asset),
    client
      .list("asset")
      .filter(({ data }) => data.aboutId === aboutId)
      .map(titleOf),
  );
  const id = await client.create("asset", { title, templateId, aboutId, config });
  // What is in it fits the version of the template it was made with.
  await client.update("asset", id, { templateRelease, designRelease });
  navigate(hrefOf({ type: "asset", id }));
}

/** Deck, Deck 2, Deck 3. */
export function nextTitle(title: string, taken: string[]): string {
  const [, base = title, count = "1"] = /^(.*\S) (\d{1,2})$/.exec(title) ?? [];
  let next = Number(count) + 1;
  while (taken.includes(`${base} ${next}`)) next += 1;
  return `${base} ${next}`;
}
