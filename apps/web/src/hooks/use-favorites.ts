import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { useClient, useList } from "./use-sync";

type View = LocalEntity<"view">;

/** A star is a saved view that leads to a record, and not to a list with filters. So it is on all devices of one person. */
export const isStar = ({ data }: View) => data.link.split("/").length > 2;

/** The records this person has given a star. What is in the trash is left out, and there again when it comes back. */
export function useFavorites(records: readonly LocalEntity[]): LocalEntity[] {
  const views = useList("view");
  return useMemo(() => {
    const byLink = new Map(records.map((record) => [hrefOf(record), record]));
    const stars = views.filter(isStar).toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
    return [...new Set(stars.flatMap(({ data }) => byLink.get(data.link) ?? []))];
  }, [records, views]);
}

/** For wherever a star is given or taken away, without drawing anything anew. */
export function useStars() {
  const client = useClient();
  const starsOf = (record: LocalEntity) =>
    client.list("view").filter(({ data }) => data.link === hrefOf(record));
  return {
    hasStar: (record: LocalEntity) => starsOf(record).length > 0,
    toggle: async (record: LocalEntity) => {
      const stars = starsOf(record);
      // Its name does not say what it leads to: nothing may stay of a record that is erased.
      if (!stars.length)
        await client.create("view", { title: t("Favorite"), link: hrefOf(record) });
      // Two, if somebody gave it on two devices without a connection.
      for (const { id } of stars) await client.delete("view", id);
    },
  };
}
