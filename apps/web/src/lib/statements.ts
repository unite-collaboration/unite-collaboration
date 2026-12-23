import type { LocalEntity, SyncClient } from "@unite/sync";
import { rememberLast } from "./remember";

export type Feedback = LocalEntity<"feedback">;

/** Which records are connected by references, from either side. */
const neighbours = rememberLast((references: readonly LocalEntity<"reference">[]) => {
  const found = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    const known = found.get(from);
    if (known) known.add(to);
    else found.set(from, new Set([to]));
  };
  for (const { data } of references) {
    add(data.fromId, data.toId);
    add(data.toId, data.fromId);
  }
  return found;
});

/** Everything that is connected with a record by a reference. */
export const connectedWith = (client: SyncClient, id: string): LocalEntity[] =>
  [...(neighbours(client.list("reference")).get(id) ?? [])].flatMap(
    (each) => client.get(each) ?? [],
  );

/** What was said about an idea. */
export const statementsAbout = (client: SyncClient, ideaId: string) =>
  connectedWith(client, ideaId).filter(
    ({ type }) => type === "feedback",
  ) as LocalEntity[] as Feedback[];

/** The ideas something that was said led to. */
export const ideasFrom = (client: SyncClient, feedbackId: string) =>
  connectedWith(client, feedbackId).filter(
    ({ type }) => type === "idea",
  ) as LocalEntity[] as LocalEntity<"idea">[];

/** The company behind something that was said, also if only the person is known. */
export const companyBehind = (client: SyncClient, { data }: Feedback): string | null =>
  data.companyId ??
  (client.get(data.contactId ?? "") as LocalEntity<"contact"> | undefined)?.data.companyId ??
  null;

/** Every company once, however often it has said so. */
export const companiesBehind = (client: SyncClient, ideaId: string): string[] => [
  ...new Set(statementsAbout(client, ideaId).flatMap((each) => companyBehind(client, each) ?? [])),
];

/** The projects and tasks an idea led to. How far it is follows from them. */
export const outcomesOf = (client: SyncClient, ideaId: string): LocalEntity[] => [
  ...new Set([
    ...connectedWith(client, ideaId).filter(({ type }) => type === "project" || type === "task"),
    ...client.list("task").filter(({ data }) => data.aboutId === ideaId),
  ] as LocalEntity[]),
];
