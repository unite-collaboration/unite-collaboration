import type { APIRoute } from "astro";
import { to } from "../links";

/** Everybody may read everything, agents as well. */
export const GET: APIRoute = ({ site, url }) => {
  const at = (path: string) => new URL(to(path), site ?? url).href;
  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${at("/sitemap.xml")}\nSitemap: ${at("/docs/sitemap-index.xml")}\n`,
  );
};
