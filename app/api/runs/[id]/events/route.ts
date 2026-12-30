import { and, asc, eq, gt } from "drizzle-orm";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { lineEvent, run } from "@/lib/db/schema";
import { readableRun } from "@/lib/server/auth";
import { refuse, route } from "@/lib/server/reply";

export const maxDuration = 300;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Streams state changes. A browser that drops reconnects with the last number it saw. */
export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  if (!(await readableRun(id))) return refuse(copy.runs.notFound, 404);
  let seen = Number(request.headers.get("last-event-id")) || 0;
  const until = Date.now() + 240_000;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (text: string) => out.enqueue(encoder.encode(text));
      try {
        send("retry: 2000\n\n");
        while (!request.signal.aborted && Date.now() < until) {
          const rows = await db()
            .select()
            .from(lineEvent)
            .where(and(eq(lineEvent.runId, id), gt(lineEvent.seq, seen)))
            .orderBy(asc(lineEvent.seq))
            .limit(200);
          for (const r of rows) {
            seen = r.seq;
            send(`id: ${r.seq}\ndata: ${JSON.stringify({ unitId: r.unitId, state: r.state, cause: r.cause, at: r.createdAt })}\n\n`);
          }
          const [now] = await db().select({ state: run.state }).from(run).where(eq(run.id, id));
          if (now?.state !== "running") {
            send(`event: done\ndata: ${JSON.stringify({ state: now?.state })}\n\n`);
            break;
          }
          if (rows.length === 0) send(": waiting\n\n");
          await wait(1500);
        }
      } finally {
        if (!request.signal.aborted) out.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
});
