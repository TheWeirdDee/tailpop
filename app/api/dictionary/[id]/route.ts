import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { now } from "@/lib/db/log";
import { dictionaryChange, dictionaryEntry } from "@/lib/db/schema";
import { DictionaryEntry } from "@/lib/records";
import { currentWorkspace } from "@/lib/server/auth";
import { body, refuse, route } from "@/lib/server/reply";

type Context = { params: Promise<{ id: string }> };

async function change(id: string, action: "edited" | "deleted", edit: Partial<DictionaryEntry>) {
  const workspaceId = await currentWorkspace();
  if (!workspaceId) return refuse(copy.new.needsKey, 403);
  const mine = and(eq(dictionaryEntry.id, id), eq(dictionaryEntry.workspaceId, workspaceId), isNull(dictionaryEntry.deletedAt));
  const [row] = await db().select().from(dictionaryEntry).where(mine);
  if (!row) return refuse(copy.errors.input, 404);
  const data = DictionaryEntry.parse({ ...(row.data as object), ...edit });
  await db().update(dictionaryEntry).set(action === "deleted" ? { deletedAt: now() } : { data }).where(mine);
  await db().insert(dictionaryChange).values({ workspaceId, entryId: id, action, data });
  return Response.json({ ok: true });
}

export const PATCH = route<Context>(async (request, { params }) => {
  const { spoken, written, name } = await body(
    request,
    z.object({ written: z.string().trim().min(1).max(200), spoken: z.string().trim().max(200), name: z.string().trim().min(2).max(80) }),
  );
  return change((await params).id, "edited", { written, spoken: spoken || null, confirmedBy: name });
});

export const DELETE = route<Context>(async (_request, { params }) => change((await params).id, "deleted", {}));
