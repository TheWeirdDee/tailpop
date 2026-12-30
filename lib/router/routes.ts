import type { Language, Voice } from "@/config/languages";
import type { Provider, Route } from "@/lib/records";

export const scribe: Route = { provider: "elevenlabs", model: "scribe_v3" };
export const geminiTranscribe: Route = { provider: "google", model: "gemini-transcribe-1" };
export const geminiText: Route = { provider: "google", model: "gemini-3.1-flash-lite" };
export const spitchTranslate: Route = { provider: "spitch", model: "spitch-translate" };
export const supplied: Route = { provider: "supplied", model: "published translation" };

const listeners = [scribe, geminiTranscribe];

export interface ListenerPair {
  first: Route;
  second: Route;
  secondSharesVoice: boolean;
}

/** The first listener never shares a provider with the voice, nor the second with the first. */
export function listenersFor(voice: Provider): ListenerPair {
  const first = listeners.find((l) => l.provider !== voice);
  const second = listeners.find((l) => l.provider !== first?.provider);
  if (!first || !second) throw new Error("Two listeners from two providers are required");
  return { first, second, secondSharesVoice: second.provider === voice };
}

/** The translator and the back-translator don't share a provider, unless Spitch is down and Gemini has to do both. */
export const backTranslatorFor = (translator: Provider): Route =>
  translator === "google" ? spitchTranslate : geminiText;

export function voiceAt(language: Language, index: number): Voice {
  const voice = language.voices[index] ?? language.voices[0];
  if (!voice) throw new Error(`${language.name} has no voice`);
  return voice;
}
