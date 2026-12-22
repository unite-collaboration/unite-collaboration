import type { Presence } from "@unite/contracts";

const NOBODY: readonly Presence[] = [];

/** Who is where, sorted by what they are looking at. Answers stay the same until they change. */
export class PresenceBoard {
  private sessions = new Map<string, Presence>();
  private ownSessionId: string | undefined;
  private others: readonly Presence[] = NOBODY;
  /** By entity, and by entity and field. */
  private places = new Map<string, readonly Presence[]>();

  get all() {
    return this.others;
  }

  at(entityId: string, field?: string): readonly Presence[] {
    return this.places.get(field === undefined ? entityId : `${entityId}:${field}`) ?? NOBODY;
  }

  /** Each of these returns the ids of the entities where something is different now. */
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
    const ids = new Set(changed.flatMap(({ focus }) => (focus ? [focus.entityId] : [])));
    for (const id of ids) {
      for (const key of [...this.places.keys()]) if (key.startsWith(id)) this.places.delete(key);
    }
    for (const presence of this.others) {
      const { focus } = presence;
      if (!focus || !ids.has(focus.entityId)) continue;
      this.add(focus.entityId, presence);
      if (focus.field !== null) this.add(`${focus.entityId}:${focus.field}`, presence);
    }
    return ids;
  }

  private add(key: string, presence: Presence) {
    this.places.set(key, [...(this.places.get(key) ?? []), presence]);
  }
}
