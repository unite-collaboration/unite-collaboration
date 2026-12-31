import type { CategoryKind } from "@unite/contracts";
import { useMemo } from "react";
import { type Category, inOrder } from "@/lib/categories";
import { useList } from "./use-sync";

/** One kind of them, in their order. */
export function useCategories(kind: CategoryKind): readonly Category[] {
  const all = useList("category");
  return useMemo(() => inOrder(all, kind), [all, kind]);
}
