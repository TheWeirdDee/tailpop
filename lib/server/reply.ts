import { z } from "zod";
import { copy } from "@/content/copy";
import { recordBlock, SpendStop } from "@/lib/db/log";
import { Blocked } from "@/lib/guardrails";

export const refuse = (message: string, status = 400, more: Record<string, unknown> = {}) =>
  Response.json({ error: message, ...more }, { status });

/** Turns every expected failure into one plain sentence, and records a block where a guardrail refused. */
export function route<C>(work: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    try {
      const origin = request.headers.get("origin");
      if (request.method !== "GET" && origin && new URL(origin).host !== request.headers.get("host"))
        return refuse(copy.errors.origin, 403);
      return await work(request, context);
    } catch (error) {
      if (error instanceof Blocked) {
        const status = error.rule === "G3" ? 429 : 400;
        return refuse(error.rule === "G3" ? copy.errors.visitor(error.message) : error.message, status, { rule: error.rule });
      }
      if (error instanceof SpendStop) return refuse(copy.line.dayCap, 429);
      if (error instanceof z.ZodError) return refuse(copy.errors.input, 400, { detail: z.prettifyError(error) });
      return refuse(copy.errors.unexpected, 500);
    }
  };
}

export async function body<T>(request: Request, schema: z.ZodType<T>, maxChars = 20_000): Promise<T> {
  const text = await request.text();
  if (text.length > maxChars) throw new z.ZodError([]);
  let value: unknown = null;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  return schema.parse(value);
}

export const block = async (error: Blocked) => {
  await recordBlock(error, null);
  return error;
};
