import { cookies, headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { today } from "@/lib/db/log";
import * as t from "@/lib/db/schema";
import { hash } from "./keys";

const cookie = "tailpop_workspace";
export const publicWorkspace = () => {
  const id = process.env.TAILPOP_PUBLIC_WORKSPACE;
  if (!id) throw new Error("TAILPOP_PUBLIC_WORKSPACE is not set");
  return id;
};

export async function workspaceForKey(key: string) {
  const [row] = await db().select({ id: t.workspace.id }).from(t.workspace).where(eq(t.workspace.keyHash, hash(key)));
  return row?.id ?? null;
}

export async function openSession(key: string) {
  (await cookies()).set(cookie, key, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** The workspace this browser holds a key for, if any. */
export async function currentWorkspace(): Promise<string | null> {
  const key = (await cookies()).get(cookie)?.value;
  return key ? workspaceForKey(key) : null;
}

/** Visitors are counted by a hash that changes every day. Addresses are never stored. */
export async function visitorId() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return hash(`${today()}:${process.env.TAILPOP_PUBLIC_WORKSPACE ?? ""}:${ip}`).slice(0, 32);
}

/** A run is readable when it belongs to the public workspace or to this browser's workspace. */
export async function readableRun(id: string) {
  const [run] = await db().select().from(t.run).where(eq(t.run.id, id));
  if (!run) return null;
  const mine = await currentWorkspace();
  const owner = mine === run.workspaceId;
  return owner || run.workspaceId === process.env.TAILPOP_PUBLIC_WORKSPACE ? { run, owner } : null;
}
