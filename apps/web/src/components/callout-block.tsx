import { createReactBlockSpec } from "@blocknote/react";
import { type CalloutColor, calloutColors, calloutConfig } from "@unite/contracts";
import { Button } from "@/components/ui/button";
import { type Tone, textTones } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { EmojiPicker } from "./emoji-picker";

const colorNames: Record<CalloutColor, string> = {
  gray: t("Gray"),
  blue: t("Blue"),
  violet: t("Violet"),
  amber: t("Amber"),
  green: t("Green"),
  red: t("Red"),
};

/** Something that stands out, with a sign and a colour. */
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
            trigger={
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-base"
                aria-label={t("Change the emoji")}
              />
            }
          >
            {icon || "💡"}
          </EmojiPicker>
        </span>
        <span ref={contentRef} className="min-w-0 flex-1" />
        <span contentEditable={false} className="callout-colors shrink-0 select-none">
          {calloutColors.map((each) => (
            <button
              key={each}
              type="button"
              aria-label={colorNames[each]}
              title={colorNames[each]}
              aria-pressed={each === color}
              onClick={() => editor.updateBlock(block, { props: { color: each } })}
              className={cn(
                "size-3.5 cursor-pointer rounded-full bg-current outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-1 aria-pressed:ring-current",
                textTones[each satisfies Tone],
              )}
            />
          ))}
        </span>
      </div>
    );
  },
});
