import { z } from "zod";
import { copy } from "@/content/copy";
import { openSession, workspaceForKey } from "@/lib/server/auth";
import { body, refuse, route } from "@/lib/server/reply";

export const POST = route(async (request) => {
  const { key } = await body(request, z.object({ key: z.string().min(20).max(100) }));
  if (!(await workspaceForKey(key))) return refuse(copy.new.badKey, 403);
  await openSession(key);
  return Response.json({ ok: true });
});
