import { filterSuggestionItems } from "@blocknote/core/extensions";
import { withCollaboration } from "@blocknote/core/yjs";
import { SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { BODY_FRAGMENT, fileUrl, MAX_QUOTE_LENGTH } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { Place } from "@/hooks/use-comments";
import { useComments } from "@/hooks/use-comments";
import { useSync } from "@/hooks/use-sync";
import { connectAwareness } from "@/lib/awareness";
import { markBlocks, textOfBlock } from "@/lib/blocks";
import { showableUrl } from "@/lib/files";
import { rememberedActor } from "@/lib/session";
import { useIsDark } from "@/lib/theme";
import { colorOf } from "./presence";

interface EditorProps {
  body: Body;
  entityId: string;
  /** Somebody wants to comment on a paragraph. */
  onComment: (draft: Place) => void;
}

export default function Editor({ body, entityId, onComment }: EditorProps) {
  const client = useSync();
  const [connection, setConnection] = useState<ReturnType<typeof connectAwareness>>();

  useEffect(() => {
    const opened = connectAwareness(client, body.doc, entityId);
    setConnection(opened);
    return () => {
      setConnection(undefined);
      opened.disconnect();
    };
  }, [client, body, entityId]);

  return (
    connection && (
      <Surface
        body={body}
        entityId={entityId}
        onComment={onComment}
        awareness={connection.awareness}
      />
    )
  );
}

interface SurfaceProps extends EditorProps {
  awareness: ReturnType<typeof connectAwareness>["awareness"];
}

function Surface({ body, awareness, entityId, onComment }: SurfaceProps) {
  const client = useSync();
  const { actors } = client;
  const actor = rememberedActor();
  const editor = useCreateBlockNote(
    withCollaboration({
      uploadFile: async (file) => fileUrl(await client.addFile(file, entityId)),
      resolveFileUrl: (url) => showableUrl(client, url),
      collaboration: {
        fragment: body.doc.getXmlFragment(BODY_FRAGMENT),
        user: { name: actor?.name ?? "", color: colorOf(actors, actor?.id ?? "") },
        provider: { awareness },
      },
    }),
    [body, awareness],
  );
  const { comments } = useComments(entityId);

  function commentHere() {
    const { block, prevBlock } = editor.getTextCursorPosition();
    // On an empty line, people mean what they have just written above.
    const isEmpty = !textOfBlock(block.id);
    const about = isEmpty && prevBlock ? prevBlock : block;
    const quote = textOfBlock(about.id).slice(0, MAX_QUOTE_LENGTH);
    // The menu gives the focus back to the text first.
    setTimeout(() => onComment({ blockId: about.id, quote }));
  }

  return (
    <BlockNoteView editor={editor} theme={useIsDark() ? "dark" : "light"} aria-label="Text">
      <style>{markBlocks(comments.flatMap(({ data }) => data.blockId ?? []))}</style>
      <SuggestionMenuController
        triggerCharacter="@"
        // Not within an e-mail address.
        shouldOpen={(tr) =>
          !/\S$/.test(
            tr.selection.$from.parent.textBetween(0, tr.selection.$from.parentOffset, " ", " "),
          )
        }
        getItems={async (query) =>
          filterSuggestionItems(
            [
              {
                title: "Comment",
                subtext: "On this paragraph. Mention people or Claude in it.",
                aliases: ["kommentar", "note"],
                icon: <MessageSquareIcon size={18} />,
                onItemClick: () => commentHere(),
              },
            ],
            query,
          )
        }
      />
    </BlockNoteView>
  );
}
