import { createReactBlockSpec } from "@blocknote/react";
import { type CalloutColor, calloutColors, calloutConfig } from "@unite/contracts";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Tone, textTones } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { EmojiPicker } from "./emoji-picker";

const colorNames: Record<CalloutColor, string> = {
  gray: t("Gray"),
  blue: t("Blue"),
  violet: t("Violet"),
  amber: t("Amber"),
  green: t("Green"),
  red: t("Red"),
};

interface ColorsProps {
  value: CalloutColor;
  onChange: (color: CalloutColor) => void;
}

const Colors = ({ value, onChange }: ColorsProps) => (
  <fieldset className="flex justify-between">
    <legend className="sr-only">{t("Colour")}</legend>
    {calloutColors.map((each) => (
      <Button
        key={each}
        variant="ghost"
        size="icon-sm"
        aria-label={colorNames[each]}
        title={colorNames[each]}
        aria-pressed={each === value}
        onClick={() => onChange(each)}
        className={textTones[each satisfies Tone]}
      >
        <span className="flex size-5 items-center justify-center rounded-full bg-current">
          {each === value && <CheckIcon aria-hidden="true" className="size-3 text-background" />}
        </span>
      </Button>
    ))}
  </fieldset>
);

/**
 * Something that stands out, with a sign and a colour. Both are chosen at the sign, so that the text has all the width there is,
 * on every device.
 */
export const calloutBlock = createReactBlockSpec(calloutConfig, {
  // Whoever goes on writing stays inside, until they leave an empty line at the end.
  experimental_keyboard: { enter: "into-children", emptyEnterResets: true },
  render: ({ block, editor, contentRef }) => {
    const { icon, color } = block.props;
    return (
      <div className="callout" data-callout={color}>
        <span contentEditable={false} className="shrink-0 select-none">
          <EmojiPicker
            value={icon}
            onChange={(chosen) => editor.updateBlock(block, { props: { icon: chosen } })}
            label={t("Change the emoji and the colour")}
            above={
              <Colors
                value={color}
                onChange={(chosen) => editor.updateBlock(block, { props: { color: chosen } })}
              />
            }
            trigger={
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-base"
                aria-label={t("Change the emoji and the colour")}
              />
            }
          >
            {icon || "💡"}
          </EmojiPicker>
        </span>
        <span ref={contentRef} className="min-w-0 flex-1" />
      </div>
    );
  },
});
