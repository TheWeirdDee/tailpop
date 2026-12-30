import { z } from "zod";
import { policy } from "@/config/policy";
import type { Provider, Route } from "@/lib/records";
import { call, json, keyFor, ProviderError, type Remote } from "./http";

export { ProviderError } from "./http";

export interface Cost {
  usd: number;
  requestId: string | null;
}
export interface Speech extends Cost {
  audio: Buffer;
}
export interface Heard extends Cost {
  transcript: string;
  detectedLanguage: string | null;
}

const parse = <T>(provider: Remote, schema: z.ZodType<T>, value: unknown): T => {
  const r = schema.safeParse(value);
  if (!r.success) throw new ProviderError(provider, "schema", z.prettifyError(r.error).slice(0, 200));
  return r.data;
};

const iso3: Record<string, string> = { yo: "yor", ha: "hau", fr: "fra" };
/** Yoruba is not on Google's published locale list, so it is left for the model to detect. */
const googleLocale: Record<string, string> = { ha: "ha-NG", fr: "fr-FR" };

const file = (audio: Buffer) => new Blob([new Uint8Array(audio)], { type: "audio/mpeg" });

const voices: Partial<Record<Provider, (text: string, language: string, model: string, voiceId: string) => Promise<Speech>>> = {
  async elevenlabs(text, language, model, voiceId) {
    const r = await call(
      "elevenlabs",
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": keyFor("elevenlabs"), "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: model, language_code: language }),
      },
    );
    return { audio: r.bytes, usd: text.length * policy.price.elevenPerChar, requestId: r.requestId };
  },
  async spitch(text, language, _model, voiceId) {
    const r = await call("spitch", "https://api.spitch.app/v1/speech", {
      method: "POST",
      headers: { authorization: `Bearer ${keyFor("spitch")}`, "content-type": "application/json" },
      body: JSON.stringify({ text, language, voice: voiceId, format: "mp3" }),
    });
    return { audio: r.bytes, usd: speechEstimate("spitch", text), requestId: r.requestId };
  },
};

/** Used to reserve budget before a take is paid for. Spitch bills by the second, so its length is estimated. */
export const speechEstimate = (provider: Provider, text: string) =>
  provider === "elevenlabs"
    ? text.length * policy.price.elevenPerChar
    : text.length * 0.085 * policy.price.spitchSpeechPerSecond;

export function speak(voice: Route & { voiceId: string }, text: string, language: string): Promise<Speech> {
  const adapter = voices[voice.provider];
  if (!adapter) throw new ProviderError(voice.provider, "unsupported", "No voice adapter");
  return adapter(text, language, voice.model, voice.voiceId);
}

const interaction = z.object({
  id: z.string().optional(),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

const said = (value: z.infer<typeof interaction>) =>
  value.steps
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .map((c) => c.text ?? "")
    .join("");

const google = (body: unknown) =>
  call("google", "https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "x-goog-api-key": keyFor("google"),
      "content-type": "application/json",
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify(body),
  });

/** Listeners get the audio and its language. They are never told what the take should say. */
export async function listen(listener: Route, audio: Buffer, seconds: number, language: string): Promise<Heard> {
  if (listener.provider === "google") {
    const locale = googleLocale[language];
    const r = await google({
      model: listener.model,
      input: [{ type: "audio", mime_type: "audio/mp3", data: audio.toString("base64") }],
      ...(locale ? { generation_config: { transcription_config: { language_codes: [locale] } } } : {}),
    });
    const value = parse("google", interaction, json(r));
    return {
      transcript: said(value).trim(),
      detectedLanguage: null,
      usd: seconds * policy.price.geminiTranscribePerSecond,
      requestId: value.id ?? r.requestId,
    };
  }
  if (listener.provider !== "elevenlabs")
    throw new ProviderError(listener.provider, "unsupported", "No listener adapter");
  const form = new FormData();
  form.set("model_id", listener.model);
  form.set("language_code", iso3[language] ?? language);
  form.set("file", file(audio), "take.mp3");
  const r = await call("elevenlabs", "https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": keyFor("elevenlabs") },
    body: form,
  });
  const value = parse("elevenlabs", z.object({ text: z.string(), language_code: z.string().nullish() }), json(r));
  return {
    transcript: value.text.trim(),
    detectedLanguage: value.language_code ?? null,
    usd: seconds * policy.price.scribePerSecond,
    requestId: r.requestId,
  };
}

/** A structured reply. A reply that fails its schema twice fails closed. */
export async function write<T>(model: Route, prompt: string, schema: z.ZodType<T>): Promise<Cost & { value: T }> {
  const { $schema: _, ...shape } = z.toJSONSchema(schema);
  let usd = 0;
  for (let attempt = 0; ; attempt++) {
    const r = await google({
      model: model.model,
      input: prompt,
      response_format: { type: "text", mime_type: "application/json", schema: shape },
    });
    const text = said(parse("google", interaction, json(r)));
    usd += (prompt.length * 0.25 + text.length * 1.5) / 4 / 1e6;
    const parsed = schema.safeParse(json({ bytes: Buffer.from(text), requestId: null }));
    if (parsed.success) return { value: parsed.data, usd, requestId: r.requestId };
    if (attempt > 0)
      throw new ProviderError("google", "schema", `Reply failed its schema twice: ${z.prettifyError(parsed.error).slice(0, 160)}`);
  }
}

export async function translate(text: string, source: string, target: string): Promise<Cost & { text: string }> {
  const r = await call("spitch", "https://api.spitch.app/v1/translate", {
    method: "POST",
    headers: { authorization: `Bearer ${keyFor("spitch")}`, "content-type": "application/json" },
    body: JSON.stringify({ text, source, target }),
  });
  const value = parse("spitch", z.object({ text: z.string().min(1) }), json(r));
  return {
    text: value.text.trim(),
    usd: text.split(/\s+/).length * policy.price.spitchTranslatePerWord,
    requestId: r.requestId,
  };
}
