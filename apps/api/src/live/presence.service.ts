import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import type { Focus, LiveMessage, Presence } from "@unite/contracts";
import { Subject } from "rxjs";

/** Agents call in instead of staying connected, so they count as present for a while. */
const AGENT_PRESENCE_MS = 2 * 60_000;
/** An agent's edit takes milliseconds. People should still get to see where it happened. */
const AGENT_EDITING_MS = 5_000;

@Injectable()
export class PresenceService implements OnApplicationShutdown {
  private readonly sessions = new Map<string, Presence>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly changed = new Subject<Extract<LiveMessage, { event: "moved" | "left" }>>();
  readonly changes = this.changed.asObservable();

  list(): Presence[] {
    return [...this.sessions.values()];
  }

  enter(sessionId: string, actorId: string) {
    this.set({ sessionId, actorId, focus: null });
  }

  focus(sessionId: string, focus: Focus | null) {
    const session = this.sessions.get(sessionId);
    if (session) this.set({ ...session, focus });
  }

  leave(sessionId: string) {
    if (this.sessions.delete(sessionId)) this.changed.next({ event: "left", data: { sessionId } });
  }

  /** Keeps an agent present, and moves its focus if one is given. */
  touchAgent(actorId: string, focus?: Focus) {
    const sessionId = `agent:${actorId}`;
    const known = this.sessions.get(sessionId);
    if (focus || !known) this.set({ sessionId, actorId, focus: focus ?? null });

    this.later(sessionId, AGENT_PRESENCE_MS, () => this.leave(sessionId));
    if (focus?.activity === "editing") {
      this.later(`${sessionId}:editing`, AGENT_EDITING_MS, () => {
        if (this.sessions.get(sessionId)?.focus === focus) {
          this.focus(sessionId, { ...focus, activity: "viewing" });
        }
      });
    }
  }

  onApplicationShutdown() {
    for (const timer of this.timers.values()) clearTimeout(timer);
  }

  /** Replaces the timer of the same name. */
  private later(name: string, delay: number, run: () => void) {
    clearTimeout(this.timers.get(name));
    this.timers.set(name, setTimeout(run, delay).unref());
  }

  private set(presence: Presence) {
    this.sessions.set(presence.sessionId, presence);
    this.changed.next({ event: "moved", data: presence });
  }
}
