import { filterSuggestionItems } from "@blocknote/core/extensions";
import { withCollaboration } from "@blocknote/core/yjs";
import {
  type DefaultReactSuggestionItem,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { BODY_FRAGMENT, fileUrl, MAX_QUOTE_LENGTH } from "@unite/contracts";
import type { Body, LocalEntity } from "@unite/sync";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useCommentMarks } from "@/hooks/use-comment-marks";
import type { Place } from "@/hooks/use-comments";
import { useComments } from "@/hooks/use-comments";
import { useLinks } from "@/hooks/use-links";
import { useList, useSync } from "@/hooks/use-sync";
import { useRecordsIn } from "@/hooks/use-text-files";
import { connectAwareness, drawCursor } from "@/lib/awareness";
import { textOfBlock } from "@/lib/blocks";
import { editorDictionary } from "@/lib/editor-language";
import { problemOf, showableUrl } from "@/lib/files";
import { t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { openLink, RecordLinkStyle, recordItems } from "./editor-links";
import { EditorMenu } from "./editor-menu";
import { EditorView, editorSchema, isWordStart } from "./editor-view";
import { colorOf } from "./presence";

interface EditorProps {
  body: Body;
  entity: LocalEntity;
  /** The place somebody is writing a comment about. */
  draft: Place | undefined;
  /** Somebody wants to comment on a paragraph. */
  onComment: (draft: Place) => void;
}

export default function Editor({ body, entity, draft, onComment }: EditorProps) {
  const entityId = entity.id;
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
        entity={entity}
        draft={draft}
        onComment={onComment}
        awareness={connection.awareness}
      />
    )
  );
}

interface SurfaceProps extends EditorProps {
  awareness: ReturnType<typeof connectAwareness>["awareness"];
}

function Surface({ body, awareness, entity, draft, onComment }: SurfaceProps) {
  const entityId = entity.id;
  const { refer } = useLinks(entity);
  const records = useRecordsIn(body.doc);
  const client = useSync();
  const { actors } = client;
  const actor = rememberedActor();
  const keep = async (file: File) => {
    try {
      return fileUrl(await client.addFile(file, entityId));
    } catch (error) {
      toast.add({ type: "error", title: problemOf(file, error as Error) });
      return "";
    }
  };
  const editor = useCreateBlockNote(
    withCollaboration({
      schema: editorSchema,
      dictionary: editorDictionary,
      links: { onClick: openLink },
      uploadFile: keep,
      resolveFileUrl: (url) => showableUrl(client, url),
      collaboration: {
        fragment: body.doc.getXmlFragment(BODY_FRAGMENT),
        user: { name: actor?.name ?? "", color: colorOf(actors, actor?.id ?? "") },
        provider: { awareness },
        renderCursor: drawCursor,
        showCursorLabels: "always",
      },
    }),
    [body, awareness],
  );
  const { comments } = useComments(entityId);
  const files = useList("file")
    .filter(({ data }) => data.targetId === entityId)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, data }) => ({
      id,
      name: data.name,
      mimeType: data.mimeType,
      url: fileUrl(id),
    }));

  const marks = useCommentMarks(
    body.doc,
    comments
      .filter(({ data }) => data.blockId && !data.parentId && !data.resolvedAt)
      .map(({ data: { blockId, quote } }) => ({ blockId, quote })),
    draft,
  );

  // The menu gives the focus back to the text first.
  const comment = (place: Place) => setTimeout(() => onComment(place));

  function commentOn(blockId: string) {
    const name = (editor.getBlock(blockId)?.props as { name?: string } | undefined)?.name;
    comment({ blockId, quote: (name || textOfBlock(blockId)).slice(0, MAX_QUOTE_LENGTH) });
  }

  function commentHere() {
    const { block, prevBlock } = editor.getTextCursorPosition();
    // On an empty line, people mean what they have just written above.
    const isEmpty = !textOfBlock(block.id);
    const words = editor.getSelectedText().trim();
    if (words && textOfBlock(block.id).includes(words)) {
      comment({ blockId: block.id, quote: words.slice(0, MAX_QUOTE_LENGTH) });
    } else commentOn(isEmpty && prevBlock ? prevBlock.id : block.id);
  }

  return (
    <EditorView
      editor={editor}
      onFile={keep}
      onComment={commentOn}
      known={files}
      tools={
        <Button
          variant="ghost"
          size="icon-sm"
          className="bn-toolbar-button"
          aria-label={t("Comment")}
          title={t("Comment")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={commentHere}
        >
          <MessageSquareIcon />
        </Button>
      }
    >
      <style>{marks}</style>
      <RecordLinkStyle client={client} ids={[...records]} />
      <SuggestionMenuController
        triggerCharacter="@"
        suggestionMenuComponent={EditorMenu}
        shouldOpen={isWordStart}
        getItems={async (query): Promise<DefaultReactSuggestionItem[]> => [
          ...filterSuggestionItems(
            [
              {
                title: t("Comment"),
                subtext: t("On this paragraph. Mention people or Claude in it."),
                aliases: ["kommentar", "note"],
                icon: <MessageSquareIcon />,
                onItemClick: () => commentHere(),
              },
            ],
            query,
          ),
          ...recordItems(client, editor, query, (id) => id === entityId, refer),
        ]}
      />
    </EditorView>
  );
}
