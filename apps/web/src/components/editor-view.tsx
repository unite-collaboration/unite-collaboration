import {
  type BlockNoteEditor,
  BlockNoteSchema,
  type BlockSchema,
  type InlineContentSchema,
  type PartialBlock,
  type StyleSchema,
} from "@blocknote/core";
import {
  FilePanelExtension,
  filterSuggestionItems,
  getDefaultSlashMenuItems,
  insertOrUpdateBlockForSlashMenu,
  SideMenuExtension,
  SuggestionMenu,
} from "@blocknote/core/extensions";
import {
  BasicTextStyleButton,
  BlockTypeSelect,
  blockTypeSelectItems,
  CreateLinkButton,
  type DefaultReactSuggestionItem,
  DragHandleMenu,
  FileCaptionButton,
  FileDeleteButton,
  FileDownloadButton,
  FilePanelController,
  type FilePanelProps,
  type FloatingUIOptions,
  FormattingToolbar,
  FormattingToolbarController,
  LinkToolbarController,
  RemoveBlockItem,
  SideMenu,
  SideMenuController,
  SuggestionMenuController,
  TableCellMergeButton,
  useComponentsContext,
  useExtension,
  useExtensionState,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import {
  AtSignIcon,
  CodeXmlIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ImageIcon,
  ListChecksIcon,
  ListCollapseIcon,
  ListIcon,
  ListOrderedIcon,
  type LucideIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  MinusIcon,
  PaperclipIcon,
  TableIcon,
  TextIcon,
  TextQuoteIcon,
  Trash2Icon,
} from "lucide-react";
import { type ComponentProps, createContext, type ReactNode, use, useRef } from "react";
import { opensRecordsAtOnce } from "@/lib/click";
import { t } from "@/lib/i18n";
import { useIsDark } from "@/lib/theme";
import { calloutBlock } from "./callout-block";
import { OtherLinkToolbar } from "./editor-links";
import { EditorMenu } from "./editor-menu";
import { editorParts } from "./editor-parts";
import { fileBlock } from "./file-block";
import { DropZone } from "./file-drop";
import { mentionContent } from "./mention";
import { audioBlock, imageBlock, videoBlock } from "./outside-media";

/** What texts are made of. Names and values are those of the editor, which the server knows as well. */
export const editorSchema = BlockNoteSchema.create().extend({
  blockSpecs: {
    file: fileBlock(),
    image: imageBlock(),
    video: videoBlock(),
    audio: audioBlock(),
    callout: calloutBlock(),
  },
  inlineContentSpecs: { mention: mentionContent },
});

type AnyEditor = BlockNoteEditor<BlockSchema, InlineContentSchema, StyleSchema>;

/** Files that are there already and can be shown in the text, too. */
export interface KnownFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
}

interface EditorViewProps {
  // biome-ignore lint/suspicious/noExplicitAny: every schema makes a type of its own
  editor: BlockNoteEditor<any, any, any>;
  /** Keeps a file and returns its address, or nothing if that was not possible. */
  onFile: (file: File) => Promise<string>;
  known?: readonly KnownFile[];
  /** To move blocks around. There has to be room on the left. */
  hasHandles?: boolean;
  /** Everybody can read it, and this person cannot change it. */
  isReadOnly?: boolean;
  /** For a whole block of any kind, from the menu at its handle. */
  onComment?: (blockId: string) => void;
  /** Further buttons for what is selected. */
  tools?: ReactNode;
  children?: ReactNode;
}

/** The editor, looking like the rest of the app. */
export function EditorView({
  editor,
  onFile,
  known = [],
  hasHandles = true,
  isReadOnly = false,
  onComment,
  tools,
  children,
}: EditorViewProps) {
  const input = useRef<HTMLInputElement>(null);

  async function insert(files: readonly File[]) {
    const blocks: PartialBlock[] = [];
    for (const file of files) {
      const url = await onFile(file);
      if (url) blocks.push(blockFor(url, file.name, file.type));
    }
    insertBlocks(editor, blocks);
  }

  function choose(accept: string) {
    if (!input.current) return;
    input.current.accept = accept;
    input.current.click();
  }

  const mention: DefaultReactSuggestionItem = {
    title: t("Mention something"),
    subtext: t("Or type @, or paste its address"),
    aliases: ["link", "reference", "record", "person", "erwähnen", "verweis", "badge"],
    icon: <AtSignIcon />,
    group: t("Text"),
    onItemClick: () => editor.getExtension(SuggestionMenu)?.openSuggestionMenu("@"),
  };

  const files: DefaultReactSuggestionItem[] = [
    {
      title: t("Picture"),
      aliases: ["image", "bild", "foto", "photo"],
      icon: <ImageIcon />,
      group: t("Files"),
      onItemClick: () => choose("image/*"),
    },
    {
      title: t("File"),
      aliases: ["datei", "upload", "pdf", "attachment", "anhang"],
      icon: <PaperclipIcon />,
      group: t("Files"),
      onItemClick: () => choose(""),
    },
    ...known.map(({ name, mimeType, url }) => ({
      title: name,
      icon: mimeType.startsWith("image/") ? <ImageIcon /> : <PaperclipIcon />,
      group: t("Already here"),
      onItemClick: () => insertBlocks(editor, [blockFor(url, name, mimeType)]),
    })),
  ];

  return (
    <BlockNoteView
      editor={editor}
      editable={!isReadOnly}
      theme={useIsDark() ? "dark" : "light"}
      aria-label={t("Text")}
      shadCNComponents={editorParts}
      slashMenu={false}
      sideMenu={false}
      filePanel={false}
      emojiPicker={false}
      formattingToolbar={false}
      linkToolbar={false}
      {...opensRecordsAtOnce}
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label={t("Files to add")}
        onChange={(event) => {
          // Copied, because clearing the field empties its list.
          const chosen = [...(event.target.files ?? [])];
          event.target.value = "";
          void insert(chosen);
        }}
      />
      <SuggestionMenuController
        triggerCharacter="/"
        suggestionMenuComponent={EditorMenu}
        getItems={async (query) =>
          filterSuggestionItems([mention, ...blockItems(editor), ...files], query)
        }
      />
      <Parts value={{ editor, onFile, onComment, tools }}>
        <FormattingToolbarController formattingToolbar={Tools} />
        <FilePanelController filePanel={ChooseFile} />
        {hasHandles && !isReadOnly && (
          <SideMenuController sideMenu={Handles} floatingUIOptions={besideFirstLine} />
        )}
      </Parts>
      <LinkToolbarController linkToolbar={OtherLinkToolbar} />
      {children}
    </BlockNoteView>
  );
}

/** Not within an e-mail address. */
export const isWordStart = ({
  selection: { $from },
}: Parameters<NonNullable<ComponentProps<typeof SuggestionMenuController>["shouldOpen"]>>[0]) =>
  !/\S$/.test($from.parent.textBetween(0, $from.parentOffset, " ", " "));

type EditorParts = Pick<EditorViewProps, "editor" | "onFile" | "onComment" | "tools">;

/**
 * For what the editor draws by itself. It takes components, and one that was made anew with every change
 * would close its menus whenever anybody does something.
 */
const Parts = createContext<EditorParts | undefined>(undefined);

/** For what is selected. */
function Tools() {
  const parts = use(Parts);
  if (!parts) return null;
  return (
    <FormattingToolbar>
      <BlockTypeSelect
        items={blockTypeSelectItems(parts.editor).filter(
          ({ type, props }) => Number(props?.level ?? 1) <= 3 && type,
        )}
      />
      <TableCellMergeButton />
      <FileCaptionButton />
      <FileDeleteButton />
      <FileDownloadButton />
      <BasicTextStyleButton basicTextStyle="bold" />
      <BasicTextStyleButton basicTextStyle="italic" />
      <BasicTextStyleButton basicTextStyle="underline" />
      <BasicTextStyleButton basicTextStyle="strike" />
      <BasicTextStyleButton basicTextStyle="code" />
      <CreateLinkButton />
      {parts.tools}
    </FormattingToolbar>
  );
}

const Handles = () => <SideMenu dragHandleMenu={BlockMenu} />;

/** What can be done with a whole block. How it looks is not up for discussion here. */
function BlockMenu() {
  const comment = use(Parts)?.onComment;
  const components = useComponentsContext();
  const blockId = useExtensionState(SideMenuExtension, { selector: (state) => state?.blockId });
  if (!components || !blockId) return null;
  const { Item } = components.Generic.Menu;
  return (
    <DragHandleMenu>
      {comment && (
        <Item
          className="bn-menu-item"
          icon={<MessageSquareIcon />}
          onClick={() => comment(blockId)}
        >
          {t("Comment")}
        </Item>
      )}
      <RemoveBlockItem>
        <Trash2Icon />
        {t("Delete")}
      </RemoveBlockItem>
    </DragHandleMenu>
  );
}

function blockFor(url: string, name: string, mimeType: string): PartialBlock {
  const kind = /^(image|video|audio)\//.exec(mimeType)?.[1] ?? "file";
  return { type: kind, props: { url, name } } as PartialBlock;
}

/** Below the line somebody is on, or instead of it if it is empty. Writing goes on after it. */
function insertBlocks(editor: AnyEditor, blocks: PartialBlock[]) {
  if (!blocks.length) return;
  const { block } = editor.getTextCursorPosition();
  const content: unknown = block.content;
  const isEmpty = Array.isArray(content) && content.length === 0;
  const added = editor.insertBlocks(blocks as never, block, "after");
  if (isEmpty) editor.removeBlocks([block]);
  const last = added.at(-1);
  if (!last) return;
  const next =
    editor.getNextBlock(last) ?? editor.insertBlocks([{ type: "paragraph" }], last, "after")[0];
  if (next) editor.setTextCursorPosition(next, "start");
  editor.focus();
}

const icons: Record<string, LucideIcon> = {
  paragraph: TextIcon,
  heading: Heading1Icon,
  heading_2: Heading2Icon,
  heading_3: Heading3Icon,
  bullet_list: ListIcon,
  numbered_list: ListOrderedIcon,
  check_list: ListChecksIcon,
  toggle_list: ListCollapseIcon,
  toggle_heading: ListCollapseIcon,
  toggle_heading_2: ListCollapseIcon,
  toggle_heading_3: ListCollapseIcon,
  quote: TextQuoteIcon,
  code_block: CodeXmlIcon,
  table: TableIcon,
  divider: MinusIcon,
};

/** The usual ones, without what hardly anybody looks for. Without explanations, more fit at once. */
function blockItems(editor: AnyEditor): DefaultReactSuggestionItem[] {
  const items = getDefaultSlashMenuItems(editor);
  const callout: DefaultReactSuggestionItem = {
    title: t("Callout"),
    aliases: ["callout", "hinweis", "note", "info", "box", "warning"],
    icon: <MegaphoneIcon />,
    group: t("Text"),
    onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "callout" } as never),
  };
  const usual = Object.entries(icons).flatMap(([key, Icon]) => {
    const item = items.find((each) => each.key === key);
    if (!item) return [];
    const { title, aliases, onItemClick } = item;
    return [{ title, ...(aliases && { aliases }), onItemClick, icon: <Icon />, group: t("Text") }];
  });
  return [...usual, callout];
}

/** For a place in a text that waits for its file. */
function ChooseFile({ blockId }: FilePanelProps) {
  const panel = useExtension(FilePanelExtension);
  const parts = use(Parts);
  if (!parts) return null;
  const { editor, onFile } = parts;
  return (
    <div className="w-72 rounded-2xl bg-popover p-2 shadow-2xl ring-1 ring-foreground/5">
      <DropZone
        className="py-4"
        onFiles={([file]) => {
          if (!file) return;
          void onFile(file).then((url) => {
            if (url) editor.updateBlock(blockId, blockFor(url, file.name, file.type));
            panel.closeMenu();
          });
        }}
      />
    </div>
  );
}

/**
 * Next to the middle of the first line of a block, however large its letters are. The editor itself only
 * knows this for its own sizes.
 */
const besideFirstLine: FloatingUIOptions = {
  useFloatingOptions: {
    middleware: [
      {
        name: "first-line",
        fn: ({ elements, rects }) => {
          const { reference } = elements;
          const block = reference instanceof Element ? reference : reference.contextElement;
          const content = block?.querySelector(".bn-block-content");
          if (!block || !content) return {};
          const text = content.querySelector(".bn-inline-content");
          const line = text ?? content;
          const height = text
            ? Number.parseFloat(getComputedStyle(text).lineHeight)
            : Math.min(content.clientHeight, 32);
          const middle =
            line.getBoundingClientRect().top - block.getBoundingClientRect().top + height / 2;
          return { y: rects.reference.y + middle - rects.floating.height / 2 };
        },
      },
    ],
  },
};
