import { copy } from "@/content/copy";
import { docs } from "@/content/docs";

export const dynamic = "force-static";

export function GET() {
  const text = [`# ${copy.site.name}\n\n${copy.site.description}`, ...docs.map((d) => `# ${d.title}\n\n${d.summary}\n\n${d.body}`)].join("\n\n---\n\n");
  return new Response(`${text}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
