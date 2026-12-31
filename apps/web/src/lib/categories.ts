import {
  type CategoryColor,
  type CategoryKind,
  comparePositions,
  type EntityType,
  inheritedCategory,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import type { Text } from "./i18n";

export type Category = LocalEntity<"category">;

/** Apart from the colours of a status, and never orange: that is for agents. */
export const categoryFills: Record<CategoryColor, string> = {
  blue: "bg-category-blue",
  teal: "bg-category-teal",
  yellow: "bg-category-yellow",
  pink: "bg-category-pink",
  green: "bg-category-green",
  violet: "bg-category-violet",
  red: "bg-category-red",
  gray: "bg-category-gray",
};
/** For what is striped, which takes the colour of its text. */
export const categoryStripes: Record<CategoryColor, string> = {
  blue: "text-category-blue",
  teal: "text-category-teal",
  yellow: "text-category-yellow",
  pink: "text-category-pink",
  green: "text-category-green",
  violet: "text-category-violet",
  red: "text-category-red",
  gray: "text-category-gray",
};
export const colorNames: Record<CategoryColor, Text> = {
  blue: "Blue",
  teal: "Teal",
  yellow: "Yellow",
  pink: "Pink",
  green: "Green",
  violet: "Violet",
  red: "Red",
  gray: "Gray",
};

/** In an address: what has no category. */
export const WITHOUT = "none";

/** One kind of them, in the order people have given them. */
export const inOrder = (categories: readonly Category[], kind: CategoryKind) =>
  categories.filter(({ data }) => data.kind === kind).toSorted(comparePositions);

/** The lists whose records can be in a category of this kind. */
const typesOf = {
  income: ["income", "invoice", "proposal", "opportunity"],
  expense: ["expense"],
} as const satisfies Record<CategoryKind, readonly EntityType[]>;

/** Everything that is in it. */
export const recordsIn = (client: SyncClient, { id, data }: Category): LocalEntity[] =>
  typesOf[data.kind].flatMap((type) =>
    (client.list(type) as readonly LocalEntity[]).filter(
      (entity) => "categoryId" in entity.data && entity.data.categoryId === id,
    ),
  );

/** Moves all that is in it into another one, or out of any, and then deletes it. Returns how to take that back. */
export async function deleteCategory(client: SyncClient, category: Category, into: string | null) {
  const { id } = category;
  const move = (records: readonly LocalEntity[], categoryId: string | null) =>
    Promise.all(
      records.map((record) => client.update(record.type as "income", record.id, { categoryId })),
    );
  const records = recordsIn(client, category);
  await move(records, into);
  await client.delete("category", id);
  return async () => {
    const gone = client.trash.find((each) => each.id === id);
    if (gone) await client.restore("category", id, gone.version);
    // What somebody has sorted anew since then stays where it is.
    const same = records.filter((record) => {
      const now = client.get(record.id);
      return now && "categoryId" in now.data && now.data.categoryId === into;
    });
    await move(same, id);
  };
}

/** What a new record is suggested to be, by what it comes from. */
export const suggestedCategory = (client: SyncClient, type: EntityType, data: object) =>
  inheritedCategory(type, data, (id) => client.get(id));
