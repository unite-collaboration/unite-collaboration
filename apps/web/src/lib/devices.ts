export const day = (at: string) => new Date(at).toLocaleDateString([], { dateStyle: "medium" });

/** "Firefox on Windows" says more than what browsers really call themselves. */
export function nameOf({ userAgent }: { userAgent: string }) {
  const find = (names: [string, RegExp][]) => names.find(([, how]) => how.test(userAgent))?.[0];
  const browser = find([
    ["Edge", /Edg/],
    ["Firefox", /Firefox|FxiOS/],
    ["Chrome", /Chrome|CriOS/],
    ["Safari", /Safari/],
  ]);
  const system = find([
    ["iPhone", /iPhone/],
    ["iPad", /iPad/],
    ["Android", /Android/],
    ["Windows", /Windows/],
    ["Mac", /Mac OS/],
    ["Linux", /Linux/],
  ]);
  return [browser, system].filter(Boolean).join(" on ") || userAgent || "Unknown device";
}
