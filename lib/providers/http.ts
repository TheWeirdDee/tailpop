import { policy } from "@/config/policy";
import type { Provider } from "@/lib/records";

export type FailureKind = "auth" | "quota" | "rate-limited" | "timeout" | "unsupported" | "schema" | "unavailable";

export class ProviderError extends Error {
  constructor(
    readonly provider: Provider,
    readonly kind: FailureKind,
    message: string,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export interface Reply {
  bytes: Buffer;
  requestId: string | null;
}

const env = { google: "GEMINI_API_KEY", elevenlabs: "ELEVENLABS_API_KEY", spitch: "SPITCH_API_KEY" } as const;
export type Remote = keyof typeof env;

export function keyFor(provider: Remote): string {
  const key = process.env[env[provider]];
  if (!key) throw new ProviderError(provider, "auth", `${env[provider]} is not set`);
  return key;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function failure(provider: Remote, status: number, body: string, retryAfter: string | null): ProviderError {
  const said = body.replace(/\s+/g, " ").slice(0, 240);
  const stated = Number(retryAfter) || Number(body.match(/retry in ([\d.]+)s/i)?.[1]) || 0;
  const spent = /quota_exceeded|insufficient|credit|PerDay/i.test(body);
  const kind: FailureKind =
    status === 402 || (spent && [401, 403, 429].includes(status))
      ? "quota"
      : status === 401 || status === 403
        ? "auth"
        : status === 429
          ? "rate-limited"
          : status >= 500
            ? "unavailable"
            : "unsupported";
  return new ProviderError(provider, kind, `${status} ${said}`, stated ? stated * 1000 : null);
}

/** One retry on a network error, a 5xx or a free call that timed out, and up to three stated waits on a 429. Nothing else is repeated. */
export async function call(provider: Remote, url: string, init: RequestInit): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    let error: ProviderError;
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(provider === "google" ? policy.googleTimeoutMs : policy.providerTimeoutMs) });
      const bytes = Buffer.from(await r.arrayBuffer());
      if (r.ok)
        return { bytes, requestId: r.headers.get("request-id") ?? r.headers.get("x-request-id") };
      error = failure(provider, r.status, bytes.toString("utf8"), r.headers.get("retry-after"));
    } catch (cause) {
      const timedOut = cause instanceof Error && cause.name === "TimeoutError";
      error = new ProviderError(provider, timedOut ? "timeout" : "unavailable", timedOut ? "No answer in time" : "Network error");
    }
    if (attempt >= (error.kind === "rate-limited" ? 3 : 1)) throw error;
    if (error.kind === "rate-limited") {
      const pause = error.retryAfterMs ?? 5000;
      if (pause > policy.providerWaitMaxMs) throw error;
      await wait(pause + Math.random() * 1500);
    } else if (error.kind === "unavailable" || (error.kind === "timeout" && provider === "google")) await wait(1500);
    else throw error;
  }
}

export const json = (reply: Reply): unknown => {
  try {
    return JSON.parse(reply.bytes.toString("utf8"));
  } catch {
    return null;
  }
};
