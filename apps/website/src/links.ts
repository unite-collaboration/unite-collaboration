export const repository = "https://github.com/unite-collaboration/unite-collaboration";
/** Who is behind unite. */
export const maker = "https://heyaudience.app";

/** Where the website is on its server, without a slash at the end: empty, or such as `/unite-collaboration` at GitHub. */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/** An address on this website, such as `/compare/`. */
export const to = (path: string) => `${base}${path}`;

/** Built by `apps/docs`, and put next to the website by `pnpm build:site`. */
export const docs = to("/docs/");
/** The whole app, with invented data, in the browser of whoever looks at it. */
export const demo = (page = "/today") => `${to("/demo/")}?${new URLSearchParams({ at: page })}`;
