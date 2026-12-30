import { copy } from "@/content/copy";

export type Sent = { ok: true; data: Record<string, unknown> } | { ok: false; error: string; data: Record<string, unknown> };

export async function send(url: string, payload?: unknown, method = "POST"): Promise<Sent> {
  try {
    const reply = await fetch(url, {
      method,
      ...(payload === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }),
    });
    const data = (await reply.json()) as Record<string, unknown>;
    if (reply.ok) return { ok: true, data };
    return { ok: false, error: typeof data.error === "string" ? data.error : copy.errors.unexpected, data };
  } catch {
    return { ok: false, error: copy.errors.unexpected, data: {} };
  }
}
