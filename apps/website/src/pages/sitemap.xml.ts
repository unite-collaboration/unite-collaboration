import type { APIRoute } from "astro";
import { tools } from "../content/compare";
import { features } from "../content/features";
import { to } from "../links";

/** All pages of the website, for `sitemap.xml` and `llms.txt`. The docs have a sitemap of their own. */
export const pages = [
  "/",
  "/features/",
  ...features.map(({ slug }) => `/features/${slug}/`),
  "/compare/",
  "/imprint/",
  ...tools.map(({ slug }) => `/compare/${slug}/`),
];

export const GET: APIRoute = ({ site, url }) => {
  const all = pages.map((page) => `<url><loc>${new URL(to(page), site ?? url).href}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
