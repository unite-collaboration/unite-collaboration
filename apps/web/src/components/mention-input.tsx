import { SendHorizontalIcon } from "lucide-react";
import {
  type ClipboardEvent,
  type FormEvent,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useRef,
} from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { useMentions } from "@/hooks/use-mentions";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ClaudeFace, Person } from "./presence";

interface MentionInputProps {
  label: string;
  placeholder: string;
  /** What is there to begin with, when something is changed. */
  defaultValue?: string;
  /** Whether Claude can be called here. */
  hasClaude?: boolean;
  /** Whether there is something to send without a text, such as a file. */
  canBeEmpty?: boolean;
  /** Room for two lines from the start, where the placeholder may need them. */
  isTall?: boolean;
  /** Left of the text. */
  before?: ReactNode;
  onSend: (text: string) => void;
  onPaste?: (event: ClipboardEvent) => void;
  onEscape?: (() => void) | undefined;
  ref?: Ref<HTMLTextAreaElement>;
}

/** Where people write to each other. Enter sends, Shift and Enter starts a new line, @ mentions. */
export function MentionInput({
  label,
  placeholder,
  defaultValue = "",
  hasClaude = true,
  canBeEmpty = false,
  isTall = false,
  before,
  onSend,
  onPaste,
  onEscape,
  ref,
}: MentionInputProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const mentions = useMentions(input, hasClaude);
  const listId = `mentions-${label.replace(/\W/g, "-")}`;
  useImperativeHandle(ref, () => input.current as HTMLTextAreaElement);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.current || (!input.current.value.trim() && !canBeEmpty)) return;
    onSend(input.current.value);
    input.current.value = "";
    mentions.close();
  }

  return (
    <form onSubmit={submit} className="relative">
      {mentions.suggestions.length > 0 && (
        <div
          id={listId}
          role="listbox"
          aria-label={t("People to mention")}
          className="absolute bottom-full z-10 mb-1 flex min-w-48 flex-col rounded-2xl bg-popover p-1 text-popover-foreground text-sm shadow-lg ring-1 ring-foreground/10"
        >
          {mentions.suggestions.map((suggestion, index) => (
            <div
              key={suggestion.actor?.id ?? "claude"}
              role="option"
              tabIndex={-1}
              aria-selected={index === mentions.index}
              className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 aria-selected:bg-muted"
              // Before the input loses the focus.
              onMouseDown={(event) => {
                event.preventDefault();
                mentions.choose(suggestion);
              }}
            >
              {suggestion.actor ? <Person actor={suggestion.actor} /> : <ClaudeFace />}
              {suggestion.label}
            </div>
          ))}
        </div>
      )}
      <InputGroup>
        {before && <InputGroupAddon align="inline-start">{before}</InputGroupAddon>}
        <InputGroupTextarea
          ref={input}
          defaultValue={defaultValue}
          onPaste={onPaste}
          rows={1}
          maxLength={100_000}
          aria-label={label}
          aria-controls={listId}
          placeholder={placeholder}
          autoComplete="off"
          className={cn("max-h-48 min-h-9", isTall && "min-h-[calc(2lh+--spacing(4))]")}
          onInput={mentions.update}
          onSelect={mentions.update}
          onBlur={mentions.close}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (mentions.onKey(event.key)) event.preventDefault();
            else if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            } else if (event.key === "Escape") onEscape?.();
          }}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton type="submit" size="icon-xs" aria-label={t("Send")}>
            <SendHorizontalIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
