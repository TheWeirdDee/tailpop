import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { listen, ProviderError, speak, write } from "@/lib/providers";

const gemini = { provider: "google" as const, model: "gemini-3.1-flash-lite" };
const reply = (text: string) => Response.json({ id: "i1", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });
const fetched = vi.fn<typeof fetch>();
const kindOf = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => (e instanceof ProviderError ? e.kind : e));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetched);
  for (const name of ["GEMINI_API_KEY", "ELEVENLABS_API_KEY", "SPITCH_API_KEY"]) vi.stubEnv(name, "test");
});
afterEach(() => {
  fetched.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("providers", () => {
  const Reply = z.object({ written: z.string() });

  it("asks once more when a reply doesn't fit its record", async () => {
    fetched.mockResolvedValueOnce(reply("not json")).mockResolvedValueOnce(reply('{"written":"Bonjour"}'));
    expect((await write(gemini, "Translate", Reply)).value).toEqual({ written: "Bonjour" });
  });
  it("G7 refuses a reply that doesn't fit twice", async () => {
    fetched.mockImplementation(async () => reply('{"other":1}'));
    expect(await kindOf(write(gemini, "Translate", Reply))).toBe("schema");
    expect(fetched).toHaveBeenCalledTimes(2);
  });
  it("waits out a rate limit, and stops after three waits", async () => {
    fetched.mockImplementation(async () => new Response("slow down", { status: 429, headers: { "retry-after": "2" } }));
    const result = kindOf(write(gemini, "Translate", Reply));
    await vi.runAllTimersAsync();
    expect(await result).toBe("rate-limited");
    expect(fetched).toHaveBeenCalledTimes(4);
  });
  it("never repeats a paid voice call that timed out", async () => {
    fetched.mockRejectedValue(new DOMException("late", "TimeoutError"));
    expect(await kindOf(speak({ provider: "elevenlabs", model: "eleven_v4", voiceId: "v" }, "Bonjour", "fr"))).toBe("timeout");
    expect(fetched).toHaveBeenCalledTimes(1);
  });
  it("sends a listener the audio and never the script", async () => {
    fetched.mockResolvedValue(Response.json({ text: "Bonjour", language_code: "fra" }));
    const heard = await listen({ provider: "elevenlabs", model: "scribe_v3" }, Buffer.from("audio"), 1, "fr");
    expect(heard.transcript).toBe("Bonjour");
    const form = fetched.mock.calls[0]?.[1]?.body as FormData;
    expect([...form.keys()].sort()).toEqual(["file", "language_code", "model_id"]);
  });
});
