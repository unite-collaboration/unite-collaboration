import type { BlockNoteEditor } from "@blocknote/core";
import {
  type DefaultReactSuggestionItem,
  LinkToolbar,
  type LinkToolbarProps,
} from "@blocknote/react";
import type { SyncClient } from "@unite/sync";
import { useLayoutEffect, useRef, useState } from "react";
import { stateOf } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { hrefOf, sections, titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { findRecords } from "@/lib/records";
import { recordIdOf } from "@/lib/text-files";
import { kindOf, RecordIcon } from "./record-badge";

const MAX_OFFERED = 8;

/** Records to mention in a text. In there, they are ordinary links, which the server and agents know, too. */
export function recordItems(
  client: SyncClient,
  // biome-ignore lint/suspicious/noExplicitAny: every schema makes a type of its own
  editor: BlockNoteEditor<any, any, any>,
  query: string,
  isLeftOut: (id: string) => boolean,
  onMention: (id: string) => void,
): DefaultReactSuggestionItem[] {
  return findRecords(client, query, isLeftOut)
    .slice(0, MAX_OFFERED)
    .map((entity) => ({
      title: titleOf(entity),
      // Titles are not unique, and the menu needs to tell them apart.
      subtext: kindOf(entity),
      icon: <RecordIcon entity={entity} />,
      group: t("Link something"),
      onItemClick: () => {
        const link = { type: "link", href: `/${hrefOf(entity)}`, content: titleOf(entity) };
        editor.insertInlineContent([link, " "] as never);
        onMention(entity.id);
      },
    }));
}

/** Records open right here, everything else in a tab of its own. */
export function openLink(event: MouseEvent) {
  const link = (event.target as Element).closest?.("a");
  const href = link?.getAttribute("href") ?? "";
  if (recordIdOf(href)) location.hash = href.slice(href.indexOf("#"));
  else if (/^(https?|mailto|tel):/i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
}

/** What a link to a record says and where it leads belongs together, so there is nothing to change. */
export const OtherLinkToolbar = (props: LinkToolbarProps) =>
  recordIdOf(props.url) ? null : <LinkToolbar {...props} />;

/**
 * Makes links to records look the way records do everywhere: with the icon of their list, in the colour of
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
          return `.bn-editor a[href^="/#/${icon.dataset.section}/"]::before { mask-image: ${image}; }`;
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
