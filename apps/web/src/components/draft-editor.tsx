import { withCollaboration } from "@blocknote/core/yjs";
import {
  type DefaultReactSuggestionItem,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { fragmentNameOf, type TextPartName } from "@unite/contracts";
import { useEffect, useState } from "react";
import { Awareness } from "y-protocols/awareness";
import type { Doc } from "yjs";
import { useSync } from "@/hooks/use-sync";
import { useRecordsIn } from "@/hooks/use-text-files";
import { editorDictionary } from "@/lib/editor-language";
import { openLink, pasteRecords, peopleItems, RecordLinkStyle, recordItems } from "./editor-links";
import { EditorMenu } from "./editor-menu";
import { EditorView, editorSchema, isWordStart } from "./editor-view";

interface DraftEditorProps {
  doc: Doc;
  part: TextPartName;
  /** Keeps a file until there is a record, and returns its address until then. */
  onFile: (file: File) => string;
}

/** The same editor as on the page of a record, for a text nobody else can see yet. */
export default function DraftEditor({ doc, part, onFile }: DraftEditorProps) {
  const client = useSync();
  const [awareness] = useState(() => new Awareness(doc));
  useEffect(() => () => awareness.destroy(), [awareness]);
  const editor = useCreateBlockNote(
    withCollaboration({
      schema: editorSchema,
      dictionary: editorDictionary,
      links: { onClick: openLink },
      pasteHandler: pasteRecords(client),
      uploadFile: async (file) => onFile(file),
      collaboration: {
        fragment: doc.getXmlFragment(fragmentNameOf(part)),
        user: { name: "", color: "" },
        provider: { awareness },
      },
    }),
    [doc],
  );
  const records = useRecordsIn(doc);
  return (
    <EditorView editor={editor} onFile={async (file) => onFile(file)} hasHandles={false}>
      <RecordLinkStyle client={client} ids={[...records]} />
      <SuggestionMenuController
        triggerCharacter="@"
        suggestionMenuComponent={EditorMenu}
        shouldOpen={isWordStart}
        getItems={async (query): Promise<DefaultReactSuggestionItem[]> => [
          ...peopleItems(client.actors, editor, query),
          ...recordItems(client, editor, query),
        ]}
      />
    </EditorView>
  );
}
