import { count, gt } from "drizzle-orm";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { newId } from "@/lib/db/log";
import { workspace } from "@/lib/db/schema";
import { openSession } from "@/lib/server/auth";
import { hash, secret } from "@/lib/server/keys";
import { refuse, route } from "@/lib/server/reply";

export const POST = route(async () => {
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [made] = await db().select({ n: count() }).from(workspace).where(gt(workspace.createdAt, dayAgo));
  if ((made?.n ?? 0) >= 100) return refuse(copy.errors.unexpected, 429);
  const key = secret();
  await db().insert(workspace).values({ id: newId("ws"), keyHash: hash(key) });
  await openSession(key);
  return Response.json({ link: `/new#key=${key}` }, { status: 201 });
});
