/** Origins from a setting, separated by commas. Whatever else is behind the domain does not count. */
export function readOrigins(setting: string): { origins: string[]; wrong: string[] } {
  const entries = setting
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const isOrigin = (entry: string) =>
    URL.canParse(entry) && /^https?:$/.test(new URL(entry).protocol);
  return {
    origins: entries.filter(isOrigin).map((entry) => new URL(entry).origin),
    wrong: entries.filter((entry) => !isOrigin(entry)),
  };
}
