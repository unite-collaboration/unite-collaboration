import { type Actor, displayName, isUnread } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useMemo } from "react";
import { addFiles } from "@/lib/files";
import { language, t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { useActors, useClient, useList, useSync } from "./use-sync";

export interface Conversation {
  /** Empty as long as nothing was said to somebody. */
  id: string;
  title: string;
  people: Actor[];
  messages: LocalEntity<"message">[];
  entity: LocalEntity<"conversation"> | undefined;
  latest: LocalEntity<"message"> | undefined;
  unread: number;
  /** How this person takes part. */
  own: LocalEntity<"participant"> | undefined;
}

function byConversation<E extends { data: { conversationId: string } }>(all: readonly E[]) {
  const groups = new Map<string, E[]>();
  for (const each of all) {
    const group = groups.get(each.data.conversationId);
    if (group) group.push(each);
    else groups.set(each.data.conversationId, [each]);
  }
  return groups;
}

/** The conversations this person takes part in, the one with the latest message first. */
export function useConversations(): Conversation[] {
  const actors = useActors();
  const conversations = useList("conversation");
  const participants = useList("participant");
  const messages = useList("message");
  const me = rememberedActor()?.id;
  return useMemo(() => {
    const said = byConversation(messages);
    const taking = byConversation(participants);
    return conversations
      .map((entity) => {
        const { id, data, createdAt } = entity;
        const all = (said.get(id) ?? []).toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
        const parts = taking.get(id) ?? [];
        const own = parts.find((part) => part.data.actorId === me);
        const people = parts.flatMap(
          (part) => actors.find((actor) => actor.id === part.data.actorId) ?? [],
        );
        const others = people.filter((person) => person.id !== me);
        return {
          id,
          entity,
          people,
          own,
          messages: all,
          latest: all.at(-1),
          title:
            data.name ||
            others.map((other) => displayName(other, actors, language)).join(", ") ||
            t("Only you"),
          unread: own ? all.filter((message) => isUnread(message, own.data)).length : 0,
          at: all.at(-1)?.createdAt ?? createdAt,
        };
      })
      .toSorted((a, b) => b.at.localeCompare(a.at));
  }, [actors, conversations, participants, messages, me]);
}

export interface Colleague {
  actor: Actor;
  /** What the two have said to each other. A new one if that is nothing yet. */
  conversation: Conversation;
  /** Somewhere in the workspace right now. */
  isHere: boolean;
}

/**
 * Everyone this person can write to, whether they have done so or not, and the conversations with several
 * people or a name. Whoever wrote last comes first.
 */
export function useContacts() {
  const conversations = useConversations();
  const { actors, presence } = useSync();
  const me = rememberedActor()?.id;
  const isDirect = ({ entity, people }: Conversation) => !entity?.data.name && people.length === 2;
  const direct = conversations.filter(isDirect);
  const colleagues = actors
    .filter(({ id, kind, disabled }) => id !== me && kind === "human" && !disabled)
    .map((actor): Colleague => {
      const known = direct.find(({ people }) => people.some(({ id }) => id === actor.id));
      return {
        actor,
        conversation: known ?? {
          id: "",
          title: displayName(actor, actors, language),
          people: [actor],
          messages: [],
          entity: undefined,
          latest: undefined,
          unread: 0,
          own: undefined,
        },
        isHere: presence.some(({ actorId }) => actorId === actor.id),
      };
    });
  const at = ({ conversation }: Colleague) => conversation.latest?.createdAt ?? "";
  const shown = new Set(colleagues.map(({ conversation }) => conversation.id));
  return {
    colleagues: colleagues.toSorted(
      (a, b) => at(b).localeCompare(at(a)) || a.actor.name.localeCompare(b.actor.name),
    ),
    // Also those with somebody who is no longer here.
    groups: conversations.filter(({ id }) => !shown.has(id)),
  };
}

/** The conversation without a name that exactly these people already have with this person. */
function between(client: SyncClient, actorIds: string[]) {
  const me = rememberedActor()?.id;
  const wanted = new Set(actorIds);
  const taking = byConversation(client.list("participant"));
  return client.list("conversation").find(({ id, data }) => {
    const others = (taking.get(id) ?? []).filter((part) => part.data.actorId !== me);
    return (
      !data.name &&
      others.length === wanted.size &&
      others.every((part) => wanted.has(part.data.actorId))
    );
  })?.id;
}

/** What can be done with a conversation. */
export function useConversationActions() {
  const client = useClient();
  return {
    /** The server adds whoever starts it. Nobody needs the same conversation twice. */
    start: async (actorIds: string[], name: string) => {
      const existing = name ? undefined : between(client, actorIds);
      if (existing) return existing;
      const conversationId = await client.create("conversation", { name });
      for (const actorId of actorIds) {
        await client.create("participant", { conversationId, actorId });
      }
      return conversationId;
    },
    /** Returns what went wrong with the files, if anything did. */
    send: async (
      conversationId: string,
      text: string,
      { files = [], replyToId = null }: { files?: File[]; replyToId?: string | null } = {},
    ) => {
      const body = text.trim();
      if (!body && !files.length) return "";
      const id = await client.create("message", { conversationId, body, replyToId });
      return addFiles(client, files, id);
    },
    edit: (id: string, text: string) => {
      const body = text.trim();
      if (body) void client.update("message", id, { body });
    },
    invite: (conversationId: string, actorId: string) =>
      void client.create("participant", { conversationId, actorId }),
    read: ({ own, latest, unread }: Conversation) => {
      if (own && latest && unread) {
        void client.update("participant", own.id, { readAt: latest.createdAt });
      }
    },
    leave: ({ own }: Conversation) => {
      if (own) void client.delete("participant", own.id);
    },
  };
}
