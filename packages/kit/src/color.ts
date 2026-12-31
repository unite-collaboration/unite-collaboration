/* Colours of companies are what they are. These make sure that words stay readable next to them. All are `#rrggbb`. */

const channels = (color: string): [number, number, number] => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1] ?? "000000";
  const full = hex.length === 3 ? [...hex].map((each) => each + each).join("") : hex;
  return [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
};
const toHex = (parts: number[]) =>
  `#${parts
    .map((part) =>
      Math.round(Math.min(255, Math.max(0, part)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** A colour between both: 0 is all of the first, 1 all of the second. */
export const mix = (first: string, second: string, share: number) => {
  const [a, b] = [channels(first), channels(second)];
  return toHex(a.map((part, index) => part + ((b[index] ?? 0) - part) * share));
};

const light = (color: string) => {
  const [red, green, blue] = channels(color).map((part) => {
    const value = part / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
/** From 1 to 21. Words need 4.5, large ones 3. */
export const contrast = (first: string, second: string) => {
  const [a, b] = [light(first), light(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** The colour itself if it can be read on `ground`, or else the nearest one that can. */
export function readable(color: string, ground = "#ffffff", least = 4.5): string {
  const goal = light(ground) > 0.18 ? "#000000" : "#ffffff";
  for (let step = 0; step < 20; step++) {
    const tried = mix(color, goal, step / 20);
    if (contrast(tried, ground) >= least) return tried;
  }
  return goal;
}
/** Whichever of both can be read better on it. */
export const onColor = (ground: string, dark = "#111111", bright = "#ffffff") =>
  contrast(ground, bright) >= 4.5 || contrast(ground, bright) >= contrast(ground, dark)
    ? bright
    : dark;
