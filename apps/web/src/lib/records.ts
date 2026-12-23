import { subjects } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { titleOf } from "./links";

/** Records whose title has all the words, those that were changed last first. */
export function findRecords(
  client: SyncClient,
  text: string,
  isLeftOut: (id: string) => boolean,
): LocalEntity[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return subjects
    .flatMap((type): readonly LocalEntity[] => client.list(type))
    .filter((entity) => {
      const title = titleOf(entity).toLowerCase();
      return title && words.every((word) => title.includes(word)) && !isLeftOut(entity.id);
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
