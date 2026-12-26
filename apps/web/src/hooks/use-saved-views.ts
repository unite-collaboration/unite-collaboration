import { entityDefinitions } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { locale, t } from "@/lib/i18n";
import { useAddress } from "@/lib/route";
import { useRemove } from "./use-remove";
import { useClient, useList } from "./use-sync";

const linkShape = entityDefinitions.view.create.shape.link;

/** The same filters are the same view, in whatever order somebody has set them. */
const inOrder = (query: string) => {
  const params = new URLSearchParams(query);
  params.sort();
  return params.toString();
};

/**
 * Lists with their filters that this person has given a name. Whatever a page keeps in its address belongs to it, so a new
 * filter needs nothing here.
 */
export function useSavedViews() {
  const client = useClient();
  const remove = useRemove();
  const { section = "", query } = useAddress();
  const filters = inOrder(query);
  const link = `/${section}${filters && `?${filters}`}`;
  const views = useList("view")
    .filter(({ data }) => data.link.split("?")[0] === `/${section}`)
    .toSorted((a, b) => a.data.title.localeCompare(b.data.title, locale));
  const current = views.find(({ data }) => data.link === link);
  return {
    views,
    current,
    canSave: !current && filters !== "" && linkShape.safeParse(link).success,
    save: (title: string) => client.create("view", { title, link }),
    rename: (id: string, title: string) => client.update("view", id, { title }),
    remove: (view: LocalEntity<"view">) =>
      remove(view, t("“{title}” was deleted", { title: view.data.title })),
  };
}
