import { site } from "@/config/site";
import { copy } from "@/content/copy";
import { docs } from "@/content/docs";

export const dynamic = "force-static";

export function GET() {
  const lines = docs.map((d) => `- [${d.title}](${site.url}/docs/${d.slug}): ${d.summary}`);
  const text = `# ${copy.site.name}\n\n> ${copy.site.description}\n\n## Docs\n${lines.join("\n")}\n\n## More\n- [Runs](${site.url}/runs)\n- [Evidence](${site.url}/evidence)\n- [Source](${site.repo})\n- [Full text](${site.url}/llms-full.txt)\n`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
