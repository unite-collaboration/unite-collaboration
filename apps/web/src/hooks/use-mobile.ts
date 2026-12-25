import { useSyncExternalStore } from "react";

const useIsBelow = (rem: number) => {
  const query = `(width < ${rem}rem)`;
  return useSyncExternalStore(
    (listener) => {
      const media = matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => matchMedia(query).matches,
  );
};

/**
 * Where the sidebar comes over the page instead of being next to it, as on a tablet held upright. The name is what the sidebar
 * of shadcn expects.
 */
export const useIsMobile = () => useIsBelow(64);

/** Where there are tabs at the bottom instead of a sidebar, the same as `md` in the styles. */
export const useIsPhone = () => useIsBelow(48);
