import { displayName, inWords } from "@unite/contracts";
import { useEffect, useRef, useState } from "react";
import { isInApp, notifications } from "@/lib/app";
import { language, t } from "@/lib/i18n";
import {
  askForPush,
  canPush,
  keepPush,
  notifyHere,
  type PushState,
  pushState,
  showsWhileOpen,
  turnPushOff,
  turnPushOn,
} from "@/lib/push";
import { rememberedActor } from "@/lib/session";
import { useAction } from "./use-action";
import { type Conversation, useConversations } from "./use-conversations";
import { useInbox } from "./use-inbox";
import { useActors } from "./use-sync";

/** Whether this device gets notifications. Undefined while that is not known yet. */
export function usePush() {
  const [on, setOn] = useState<PushState>();
  const action = useAction();
  // Pressing the switch also gives the window its focus. What was asked before must not undo what was chosen.
  const latest = useRef(0);
  const decide = (state: PushState) => {
    latest.current++;
    setOn(state);
  };
  useEffect(() => {
    const look = () => {
      const own = ++latest.current;
      const answer = (state: PushState) => own === latest.current && setOn(state);
      void pushState().then(answer, () => answer(false));
    };
    look();
    // They may come back from the settings of the system.
    addEventListener("focus", look);
    return () => removeEventListener("focus", look);
  }, []);
  return {
    possible: canPush(),
    on,
    ...action,
    toggle: () =>
      action.run(async () => {
        if (!on || on === "blocked") return decide(await turnPushOn());
        await turnPushOff();
        decide(false);
      }),
    openSettings: () => void notifications({ do: "settings" }),
  };
}

/** Tells the server once per start where to reach this device. */
export function useKeepPush() {
  useEffect(() => void keepPush().catch(() => {}), []);
}

/** Whoever has just signed in is asked whether they want to hear what is new. */
export function useAskForPush() {
  useEffect(() => void askForPush().catch(() => {}), []);
}

/** Where the browser cannot be woken up, unite says what is new itself, as long as it is open. */
export function useNotifyWhileOpen() {
  const { items } = useInbox();
  const actors = useActors();
  const conversations = useConversations();
  const known = useRef<Set<string>>(undefined);
  useEffect(() => {
    const before = known.current;
    const messages = conversations.flatMap((conversation) => newestOf(conversation) ?? []);
    // All of them, or an older one would be news when the latest is deleted.
    const said = conversations.flatMap(({ own, messages }) =>
      messages.map(({ createdAt }) => ({ id: own?.id, at: createdAt })),
    );
    known.current = new Set([...items, ...said].map(({ id, at }) => `${id} ${at}`));
    // The app knows better which account somebody is looking at, see `Notifications.swift`.
    if (!before || (!isInApp() && document.hasFocus()) || !showsWhileOpen()) return;
    for (const { id, at, by, reason, title, text } of items) {
      if (before.has(`${id} ${at}`)) continue;
      void notifyHere({ id, title: `${by?.name ?? ""} ${reason} ${title}`.trim(), text });
    }
    for (const { id, at, byId, name, isGroup, body } of messages) {
      if (before.has(`${id} ${at}`)) continue;
      const by = actors.find((actor) => actor.id === byId);
      const author = { name: by ? displayName(by, actors, language) : "" };
      const title = isGroup
        ? t("{name} wrote to a group", author)
        : t("{name} wrote to you", author);
      const text = inWords(body) || t("Sent a file");
      void notifyHere({ id, title, text: name ? `${name}: ${text}` : text });
    }
  }, [items, conversations]);
}

/** The latest unread message, the same way as the server says it. Whoever is named in it hears of it through the inbox. */
function newestOf({ own, unread, latest, entity, people }: Conversation) {
  const me = rememberedActor()?.id;
  if (!own || !unread || !latest || latest.createdBy === me) return undefined;
  if (latest.data.mentions.some(({ actorId }) => actorId === me)) return undefined;
  const name = entity?.data.name ?? "";
  return {
    id: own.id,
    at: latest.createdAt,
    byId: latest.createdBy,
    name,
    isGroup: Boolean(name) || people.length > 2,
    body: latest.data.body,
  };
}
