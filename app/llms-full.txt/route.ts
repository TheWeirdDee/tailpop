import { copy } from "@/content/copy";

export const dynamic = "force-static";

export function GET() {
  return new Response(`# ${copy.site.name}\n\n> ${copy.site.description}\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
