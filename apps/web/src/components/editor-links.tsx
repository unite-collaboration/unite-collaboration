import type { BlockNoteEditor } from "@blocknote/core";
import {
  type DefaultReactSuggestionItem,
  LinkToolbar,
  type LinkToolbarProps,
} from "@blocknote/react";
import { type Actor, canBeMentioned, displayName, MEMBER } from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { useLayoutEffect, useRef, useState } from "react";
import { stateOf } from "@/lib/choices";
import { language, t } from "@/lib/i18n";
import { sections, titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { findRecords } from "@/lib/records";
import { navigate } from "@/lib/route";
import { recordIdOf, recordIdOfAddress } from "@/lib/text-files";
import { AgentFace, Person } from "./presence";
import { kindOf, RecordIcon } from "./record-badge";

const MAX_OFFERED = 8;

// biome-ignore lint/suspicious/noExplicitAny: every schema makes a type of its own
type AnyEditor = BlockNoteEditor<any, any, any>;

function insertMention(editor: AnyEditor, entity: string, id: string, title: string) {
  const mention = { type: "mention", props: { entity, id, title } };
  editor.insertInlineContent([mention, " "] as never);
}

/**
 * In a text, nobody calls the agent: it comes only for a comment. Whoever tries gets one, with everything they have
 * written after the @ so far.
 */
export function agentItems(
  agent: string,
  query: string,
  onAsk: (text: string) => void,
): DefaultReactSuggestionItem[] {
  const [name = "", ...request] = query.trimStart().split(/\s+/);
  const isMeant =
    request.length > 0
      ? name.replace(/[^\p{L}\p{N}_-]$/u, "").toLowerCase() === agent.toLowerCase()
      : agent.toLowerCase().startsWith(name.toLowerCase());
  if (!isMeant) return [];
  return [
    {
      title: t("Ask {agent} in a comment", { agent }),
      subtext: t("Agents do not read along in the text."),
      icon: <AgentFace />,
      onItemClick: () => onAsk(`@${agent.toLowerCase()} ${request.join(" ")}`),
    },
  ];
}

/** Members to name in a text. They hear of it. */
export function peopleItems(
  actors: readonly Actor[],
  editor: AnyEditor,
  query: string,
): DefaultReactSuggestionItem[] {
  const words = query.toLowerCase();
  return actors
    .filter((actor) => canBeMentioned(actor) && actor.name.toLowerCase().includes(words))
    .slice(0, MAX_OFFERED)
    .map((actor) => ({
      title: displayName(actor, actors, language),
      icon: <Person actor={actor} />,
      group: t("People"),
      onItemClick: () => insertMention(editor, MEMBER, actor.id, actor.name),
    }));
}

/** Records to name in a text. The server connects the two as long as the text does. */
export function recordItems(
  client: SyncClient,
  editor: AnyEditor,
  query: string,
  isLeftOut: (id: string) => boolean = () => false,
): DefaultReactSuggestionItem[] {
  return findRecords(client, query, isLeftOut)
    .slice(0, MAX_OFFERED)
    .map((entity) => ({
      title: titleOf(entity),
      // Titles are not unique, and the menu needs to tell them apart.
      subtext: kindOf(entity),
      icon: <RecordIcon entity={entity} />,
      group: t("Mention something"),
      onItemClick: () => insertMention(editor, entity.type, entity.id, titleOf(entity)),
    }));
}

/** The address of a record becomes its badge. Everything else, and a link for words that are selected, stays as it is. */
export const pasteRecords =
  (client: SyncClient) =>
  ({
    event,
    editor,
    defaultPasteHandler,
  }: {
    event: ClipboardEvent;
    editor: AnyEditor;
    defaultPasteHandler: () => boolean | undefined;
  }) => {
    const words = (event.clipboardData?.getData("text/plain") ?? "").split(/(\s+)/);
    const records = words.map((word) => client.get(recordIdOfAddress(word) ?? ""));
    const isCode = editor.getTextCursorPosition().block.type === "codeBlock";
    // Several lines are blocks of their own, and those the editor makes itself.
    const isOneLine = !words.some((word) => word.trim() === "" && word.includes("\n"));
    if (!records.some(Boolean) || !isOneLine || isCode || editor.getSelectedText()) {
      return defaultPasteHandler();
    }
    const content = words.flatMap((word, index): unknown[] => {
      const entity = records[index];
      if (!entity) return word ? [word] : [];
      const props = { entity: entity.type, id: entity.id, title: titleOf(entity) };
      return [{ type: "mention", props }];
    });
    // Writing goes on after it.
    if (records.at(-1)) content.push(" ");
    editor.insertInlineContent(content as never);
    return true;
  };

/** Records open right here, everything else in a tab of its own. */
export function openLink(event: MouseEvent) {
  const link = (event.target as Element).closest?.("a");
  const href = link?.getAttribute("href") ?? "";
  if (recordIdOf(href)) navigate(href);
  else if (/^(https?|mailto|tel):/i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
}

/** What a link to a record says and where it leads belongs together, so there is nothing to change. */
export const OtherLinkToolbar = (props: LinkToolbarProps) =>
  recordIdOf(props.url) ? null : <LinkToolbar {...props} />;

/**
 * Texts from before there were mentions have links instead. Makes those look the way records do everywhere: with the icon of their list, in the colour of
 * their status. Only a style, so that the text stays an ordinary one.
 */
export function RecordLinkStyle({ client, ids }: { client: SyncClient; ids: readonly string[] }) {
  const icons = useRef<HTMLDivElement>(null);
  const [masks, setMasks] = useState("");
  useLayoutEffect(() => {
    const drawn = [...(icons.current?.querySelectorAll<SVGElement>("[data-section]") ?? [])];
    setMasks(
      drawn
        .map((icon) => {
          const image = `url("data:image/svg+xml,${encodeURIComponent(icon.outerHTML)}")`;
          return `.bn-editor a:is([href^="/${icon.dataset.section}/"], [href^="/#/${icon.dataset.section}/"])::before { mask-image: ${image}; }`;
        })
        .join("\n"),
    );
  }, []);
  const tones = ids.flatMap((id) => {
    const entity = client.get(id);
    const state = entity && stateOf(entity);
    return state
      ? [`.bn-editor a[href$="/${CSS.escape(id)}"] { --record-tone: var(--tone-${state.tone}); }`]
      : [];
  });
  return (
    <>
      <div ref={icons} hidden>
        {Object.entries(sections).map(([section, type]) => {
          const Icon = typeIcons[type];
          return Icon && <Icon key={section} data-section={section} aria-label={typeNames[type]} />;
        })}
      </div>
      <style>{[masks, ...tones].join("\n")}</style>
    </>
  );
}
