import type { APIRoute } from "astro";
import { CHECKED, criteria, tools, unite } from "../content/compare";
import { features } from "../content/features";
import { questions } from "../content/questions";
import { repository, to } from "../links";

/** The whole website in words, for agents that somebody asks about unite. See llmstxt.org. */
export const GET: APIRoute = ({ site, url }) => {
  const at = (path: string) => new URL(to(path), site ?? url).href;
  const text = `# unite

> unite is an open source workspace (MIT) for people and agents. Tasks, projects, documents, meetings with transcripts made on the device, a CRM, proposals, invoices and a financial outlook are in one app. It works offline, has native apps for iPhone, iPad and Mac, and runs on your own server.

- Source code: ${repository}
- Try it without an account, with invented data: ${at("/demo/")}
- Documentation: ${at("/docs/")}
- State: pre-alpha, the first alpha release is close. There is no hosted version, and the apps are not in the App Store yet.

## Features

${features
  .map(
    ({ name, slug, description, parts, also, limits }) =>
      `### [${name}](${at(`/features/${slug}/`)})\n\n${description}\n\n${parts.map((part) => `- ${part.title}: ${part.text}`).join("\n")}\n${also.map((each) => `- ${each}`).join("\n")}${limits ? `\n\nLimits:\n\n${limits.map((each) => `- ${each}`).join("\n")}` : ""}`,
  )
  .join("\n\n")}

## Questions

${questions.map(({ question, answer }) => `### ${question}\n\n${answer}`).join("\n\n")}

## Compared with other tools (checked on ${CHECKED})

What unite has:

${Object.entries(criteria)
  .map(([key, title]) => `- ${title}: ${unite[key as keyof typeof unite][1]}`)
  .join("\n")}

${tools
  .map(
    ({ name, slug, difference, forUnite, forThem }) =>
      `### [unite vs ${name}](${at(`/compare/${slug}/`)})\n\n${difference}\n\n- Choose unite if: ${forUnite.join("; ")}\n- Choose ${name} if: ${forThem.join("; ")}`,
  )
  .join("\n\n")}

## Documentation

- [What is unite?](${at("/docs/start/what-is-unite/")})
- [Quick start](${at("/docs/start/quick-start/")})
- [Install](${at("/docs/self-hosting/install/")})
- [Connect an agent](${at("/docs/agents/connect/")})
- [MCP tools](${at("/docs/reference/mcp-tools/")})
- [Move in from another tool](${at("/docs/agents/import/")})
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
