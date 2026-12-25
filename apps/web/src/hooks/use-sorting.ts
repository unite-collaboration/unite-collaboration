import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { fieldOf } from "@/lib/fields";
import { sortBy } from "@/lib/lists";
import { setQuery, useAddress } from "@/lib/route";
import { useClient } from "./use-sync";

export interface Sorting {
  /** The field the list is sorted by, if somebody has chosen one. */
  by: string | undefined;
  isDescending: boolean;
  /** Upwards, downwards, and back to the usual order. */
  toggle: (field: string) => void;
  /** Without a field, the usual order. */
  sort: (field: string, isDescending?: boolean) => void;
}

/** Lists can be sorted by any column. Like a filter, that is part of the address. */
export function useSorting(type: EntityType, entities: readonly LocalEntity[]) {
  const client = useClient();
  const sort = new URLSearchParams(useAddress().query).get("sort") ?? "";
  const isDescending = sort.startsWith("-");
  const field = fieldOf(type, sort.replace("-", ""));
  const sorted = useMemo(
    () => (field ? sortBy(client, entities, field, isDescending) : entities),
    [client, entities, field, isDescending],
  );
  const sorting: Sorting = {
    by: field?.name,
    isDescending,
    sort: (name, isDown = false) => setQuery({ sort: name && isDown ? `-${name}` : name }),
    toggle: (name) => {
      if (name !== field?.name) setQuery({ sort: name });
      else setQuery({ sort: isDescending ? "" : `-${name}` });
    },
  };
  return { sorted, sorting };
}
