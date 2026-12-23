import type { Presence } from "@unite/contracts";

const NOBODY: readonly Presence[] = [];

/** What people who have a part of the app open are listed under. */
export const placeKey = (place: string) => `place:${place}`;

/** Who is where, sorted by what they are looking at. Answers stay the same until they change. */
export class PresenceBoard {
  private sessions = new Map<string, Presence>();
  private ownSessionId: string | undefined;
  private others: readonly Presence[] = NOBODY;
  /** By part of the app, by entity, and by entity and field. */
  private places = new Map<string, readonly Presence[]>();

  get all() {
    return this.others;
  }

  /** `where` is the id of an entity or a `placeKey`. */
  at(where: string, field?: string): readonly Presence[] {
    return this.places.get(field === undefined ? where : `${where}:${field}`) ?? NOBODY;
  }

  /** Each of these returns the entities and parts of the app where something is different now. */
  replace(sessions: Presence[], ownSessionId: string | undefined): Set<string> {
    const before = [...this.sessions.values()];
    this.ownSessionId = ownSessionId;
    this.sessions = new Map(sessions.map((presence) => [presence.sessionId, presence]));
    return this.update([...before, ...sessions]);
  }

  move(presence: Presence): Set<string> {
    const before = this.sessions.get(presence.sessionId);
    this.sessions.set(presence.sessionId, presence);
    return this.update(before ? [before, presence] : [presence]);
  }

  leave(sessionId: string): Set<string> {
    const before = this.sessions.get(sessionId);
    this.sessions.delete(sessionId);
    return this.update(before ? [before] : []);
  }

  private update(changed: Presence[]): Set<string> {
    this.others = [...this.sessions.values()].filter(
      (each) => each.sessionId !== this.ownSessionId,
    );
    const touched = new Set(changed.flatMap(whereIs));
    for (const where of touched) {
      for (const key of [...this.places.keys()]) {
        if (key === where || key.startsWith(`${where}:`)) this.places.delete(key);
      }
    }
    for (const presence of this.others) {
      const { focus, place } = presence;
      if (place && touched.has(placeKey(place))) this.add(placeKey(place), presence);
      if (!focus || !touched.has(focus.entityId)) continue;
      this.add(focus.entityId, presence);
      if (focus.field !== null) this.add(`${focus.entityId}:${focus.field}`, presence);
    }
    return touched;
  }

  private add(key: string, presence: Presence) {
    this.places.set(key, [...(this.places.get(key) ?? []), presence]);
  }
}

const whereIs = ({ focus, place }: Presence) => [
  ...(focus ? [focus.entityId] : []),
  ...(place ? [placeKey(place)] : []),
];
