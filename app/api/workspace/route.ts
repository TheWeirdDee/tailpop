import { sql } from "drizzle-orm";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { db, oneAtATime } from "@/lib/db/client";
import { newId } from "@/lib/db/log";
import { openSession } from "@/lib/server/auth";
import { hash, secret } from "@/lib/server/keys";
import { refuse, route } from "@/lib/server/reply";

export const POST = route(async () => {
  const key = secret();
  const [, made] = await db().batch([
    oneAtATime("workspaces"),
    db().execute(sql`
      insert into workspace (id, key_hash) select ${newId("ws")}, ${hash(key)}
      where (select count(*) from workspace where created_at > now() - interval '1 day') < ${policy.workspacesPerDay}
      returning id`),
  ]);
  if (made.rows.length === 0) return refuse(copy.new.workspacesFull, 429);
  await openSession(key);
  return Response.json({ link: `/new#key=${key}` }, { status: 201 });
});
