import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { connectedWith } from "@/lib/statements";
import { useSync } from "./use-sync";

/** What can come out of a meeting, in the order people look for it. */
export const outcomeTypes = [
  "decision",
  "task",
  "opportunity",
  "project",
  "idea",
  "feedback",
] as const satisfies EntityType[];

/** Everything that came out of a meeting or was changed there. That follows from how it is connected. */
export function useOutcome(meetingId: string) {
  const client = useSync();
  const found = new Set(connectedWith(client, meetingId));
  for (const each of client.list("task"))
    if (each.data.aboutId === meetingId) found.add(each as never);
  for (const type of ["decision", "feedback"] as const) {
    for (const each of client.list(type))
      if (each.data.meetingId === meetingId) found.add(each as never);
  }
  const all = [...found] as LocalEntity[];
  const own = client.get(meetingId) as LocalEntity<"meeting"> | undefined;
  for (const id of [own?.data.opportunityId, own?.data.projectId]) {
    const each = client.get(id ?? "");
    if (each && !found.has(each)) all.push(each);
  }
  return outcomeTypes.flatMap((type) => {
    const inside = all.filter((each) => each.type === type);
    return inside.length ? [{ type, inside }] : [];
  });
}
