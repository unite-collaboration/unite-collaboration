import { type ReactElement, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/lib/i18n";

/** The ones people mostly look for. Any other can be typed or pasted. */
const common =
  "💡 📌 ⚠️ ❗ ❓ ✅ ❌ 🚧 🔥 ⭐ 🎯 🚀 📈 📉 📊 💰 💬 📣 📝 📄 📚 📅 ⏰ 🔒 🔑 🔗 🧪 🛠️ ⚙️ 🎨 🎬 🎤 🤝 👥 👋 🙏 🎉 🏆 🌍 🌱 ☀️ 🧭 🧩 🗺️ 🏠 ✈️ ☕ ❤️".split(
    " ",
  );

const isEmoji = (text: string) => /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}/u.test(text);

interface EmojiPickerProps {
  value: string;
  onChange: (emoji: string) => void;
  /** What opens it, and what is on it. */
  trigger: ReactElement;
  children: ReactNode;
  /** What else is chosen here, and what all of it is called then. */
  above?: ReactNode;
  label?: string;
  /** Whether there can also be none. */
  isOptional?: boolean;
}

/** For the sign in front of a title or a callout. */
export function EmojiPicker(props: EmojiPickerProps) {
  const { value, onChange, trigger, children, above, label, isOptional = false } = props;
  const [isOpen, setIsOpen] = useState(false);
  const choose = (emoji: string) => {
    onChange(emoji);
    setIsOpen(false);
  };
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={label ?? t("Choose an emoji")}
        className="w-72 gap-3 p-3"
      >
        {above}
        <Input
          aria-label={t("Another emoji")}
          placeholder={t("Another emoji")}
          autoComplete="off"
          maxLength={32}
          onChange={({ target }) => {
            const emoji = [...new Intl.Segmenter().segment(target.value)].at(-1)?.segment ?? "";
            if (isEmoji(emoji)) choose(emoji);
          }}
        />
        <div className="grid grid-cols-8 gap-0.5">
          {common.map((emoji) => (
            <Button
              key={emoji}
              variant={emoji === value ? "secondary" : "ghost"}
              size="icon-sm"
              className="text-base"
              onClick={() => choose(emoji)}
            >
              {emoji}
            </Button>
          ))}
        </div>
        {isOptional && value && (
          <Button variant="ghost" size="sm" onClick={() => choose("")}>
            {t("Without an emoji")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
