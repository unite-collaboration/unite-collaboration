import { filterSuggestionItems } from "@blocknote/core/extensions";
import { withCollaboration } from "@blocknote/core/yjs";
import {
  type DefaultReactSuggestionItem,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { fileUrl, fragmentNameOf, MAX_QUOTE_LENGTH, type TextPartName } from "@unite/contracts";
import type { Body, LocalEntity } from "@unite/sync";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useCommentMarks } from "@/hooks/use-comment-marks";
import { type Draft, NOWHERE, type Place, useComments } from "@/hooks/use-comments";
import { useList, useSync } from "@/hooks/use-sync";
import { useRecordsIn } from "@/hooks/use-text-files";
import { useAgentName } from "@/lib/agent";
import { connectAwareness, drawCursor } from "@/lib/awareness";
import { textOfBlock } from "@/lib/blocks";
import { editorDictionary } from "@/lib/editor-language";
import { colorOf } from "@/lib/faces";
import { problemOf, showableUrl } from "@/lib/files";
import { t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { timeAt, timeReferences } from "@/lib/time-references";
import {
  agentItems,
  openLink,
  pasteRecords,
  peopleItems,
  RecordLinkStyle,
  recordItems,
} from "./editor-links";
import { EditorMenu } from "./editor-menu";
import { EditorView, editorSchema, isWordStart } from "./editor-view";

interface EditorProps {
  body: Body;
  entity: LocalEntity;
  /** Which of its texts. Most have only one. */
  part?: TextPartName;
  /** Somebody clicked on a time such as [16:45]. Without it, these are ordinary text. */
  onTime?: ((at: number) => void) | undefined;
  /** The place somebody is writing a comment about. */
  draft: Place | undefined;
  /** Somebody wants to comment on a paragraph. */
  onComment: (draft: Draft) => void;
  isReadOnly?: boolean | undefined;
}

export default function Editor(props: EditorProps) {
  const { body, entity, part = "notes" } = props;
  const entityId = entity.id;
  const client = useSync();
  const [connection, setConnection] = useState<ReturnType<typeof connectAwareness>>();

  useEffect(() => {
    const opened = connectAwareness(client, body.doc, entityId, fragmentNameOf(part));
    setConnection(opened);
    return () => {
      setConnection(undefined);
      opened.disconnect();
    };
  }, [client, body, entityId, part]);

  return connection && <Surface {...props} part={part} awareness={connection.awareness} />;
}

interface SurfaceProps extends EditorProps {
  part: TextPartName;
  awareness: ReturnType<typeof connectAwareness>["awareness"];
}

function Surface(props: SurfaceProps) {
  const { body, part, awareness, entity, draft, onComment, onTime, isReadOnly } = props;
  const entityId = entity.id;
  const records = useRecordsIn(body.doc);
  const client = useSync();
  const { actors } = client;
  const hasTimes = onTime !== undefined;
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
      extensions: hasTimes ? [timeReferences] : [],
      dictionary: editorDictionary,
      links: { onClick: openLink },
      pasteHandler: pasteRecords(client),
      uploadFile: keep,
      resolveFileUrl: (url) => showableUrl(client, url),
      collaboration: {
        fragment: body.doc.getXmlFragment(fragmentNameOf(part)),
        user: { name: actor?.name ?? "", color: colorOf(actors, actor?.id ?? "") },
        provider: { awareness },
        renderCursor: drawCursor,
        showCursorLabels: "always",
      },
    }),
    [body, part, awareness, hasTimes],
  );
  const agentName = useAgentName();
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
  const comment = (draft: Draft) => setTimeout(() => onComment(draft));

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

  /** Of what is on this line already, the agent is told. Otherwise, it is about the whole record. */
  function askAgent(text: string) {
    const { block } = editor.getTextCursorPosition();
    const quote = textOfBlock(block.id).slice(0, MAX_QUOTE_LENGTH);
    comment({ ...(quote ? { blockId: block.id, quote } : NOWHERE), text });
  }

  const view = (
    <EditorView
      editor={editor}
      onFile={keep}
      onComment={commentOn}
      known={files}
      isReadOnly={isReadOnly ?? false}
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
          ...agentItems(agentName, query, askAgent),
          ...filterSuggestionItems(
            [
              {
                title: t("Comment"),
                subtext: t("On this paragraph. @ mentions somebody."),
                aliases: ["kommentar", "note"],
                icon: <MessageSquareIcon />,
                onItemClick: () => commentHere(),
              },
            ],
            query,
          ),
          ...peopleItems(actors, editor, query),
          ...recordItems(client, editor, query, (id) => id === entityId),
        ]}
      />
    </EditorView>
  );
  if (!onTime) return view;
  return (
    // What can be clicked is in the text, and the same place is in the transcript
    <div
      onClickCapture={({ target }) => {
        const at = timeAt(target);
        if (at !== undefined) onTime(at);
      }}
    >
      {view}
    </div>
  );
}
