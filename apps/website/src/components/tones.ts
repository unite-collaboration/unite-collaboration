/** The loud colours, each with the colour of text that can be read on it. Few of them, or none stands out. */
export const tones = {
  lime: "bg-lime text-ink",
  pink: "bg-pink text-ink",
  blue: "bg-blue text-white",
  violet: "bg-violet text-white",
} as const;
export type Tone = keyof typeof tones;

/** What all the other boxes look like. */
export const calm = "border bg-card";
