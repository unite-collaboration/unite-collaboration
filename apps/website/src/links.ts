export const repository = "https://github.com/unite-collaboration/unite-collaboration";
/** Who is behind unite. */
export const maker = "https://heyaudience.app";

/** Whoever wants unite without a server of their own writes an email, so that nothing about them is kept here. */
export const waitingList =
  "mailto:hello@heyaudience.app?subject=unite%2C%20hosted&body=Tell%20me%20when%20there%20is%20a%20hosted%20version.";

/** Where the website is on its server, without a slash at the end: empty, or such as `/unite-collaboration` at GitHub. */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/** An address on this website, such as `/compare/`. */
export const to = (path: string) => `${base}${path}`;

/** Built by `apps/docs`, and put next to the website by `pnpm build:site`. */
export const docs = to("/docs/");
/** The whole app, with invented data, in the browser of whoever looks at it. */
export const demo = (page = "/today") => `${to("/demo/")}?${new URLSearchParams({ at: page })}`;
