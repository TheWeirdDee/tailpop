import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

let open: NeonHttpDatabase<typeof schema> | null = null;

export function db() {
  if (!open) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    open = drizzle(neon(url), { schema });
  }
  return open;
}

/** Goes first in a batch. Requests that hold the same name wait for each other, so a count made after it can't go stale. */
export const oneAtATime = (name: string) => db().execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);
