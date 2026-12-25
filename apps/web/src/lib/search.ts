const WANTED = "unite:search";

/** Opens the search in everything, with these words in it. */
export const searchFor = (words: string) =>
  dispatchEvent(new CustomEvent(WANTED, { detail: words }));

export function onSearchWanted(open: (words: string) => void): () => void {
  const listen = (event: Event) => open((event as CustomEvent<string>).detail);
  addEventListener(WANTED, listen);
  return () => removeEventListener(WANTED, listen);
}
