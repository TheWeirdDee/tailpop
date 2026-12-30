import type { CheckName, Route } from "@/lib/records";

export type Voice = Route & { voiceId: string; secondsPerChar: number; ratedOn: number };

export interface FalseFails {
  check: CheckName;
  failed: number;
  of: number;
}

export interface Language {
  code: string;
  name: string;
  locale: string;
  voices: Voice[];
  /** How numbers are spoken unless a run says otherwise. A Yoruba voice misread a year written in digits in testing. */
  numbers: "as-written" | "own-language";
  checks: CheckName[];
  off: { check: CheckName; why: string }[];
  /** Good recordings the first listener made a check fail, 29 Dec 2026. */
  cleanTakes: FalseFails[];
  humanChecked: { by: string; clips: number; on: string } | null;
}

export interface NotOffered {
  code: string;
  name: string;
  reason: string;
}

const eleven = (secondsPerChar: number, ratedOn: number): Voice => ({
  provider: "elevenlabs",
  model: "eleven_v4",
  voiceId: "JBFqnCBsd6RMkjVDRZzb",
  secondsPerChar,
  ratedOn,
});

const meaningOff = {
  check: "meaning" as const,
  why: "The back-translation changed correct numbers in testing, so it is shown to people and never decides a line.",
};

export const languages: Language[] = [
  {
    code: "yo",
    name: "Yoruba",
    locale: "yo-NG",
    numbers: "own-language",
    voices: [
      { provider: "spitch", model: "spitch-tts", voiceId: "funmi", secondsPerChar: 0.073, ratedOn: 11 },
      eleven(0.082, 2),
    ],
    checks: ["timing", "numbers", "names", "glossary", "dropped-words", "audio"],
    off: [meaningOff],
    cleanTakes: [
      { check: "dropped-words", failed: 0, of: 11 },
      { check: "names", failed: 0, of: 6 },
    ],
    humanChecked: null,
  },
  {
    code: "fr",
    name: "French",
    locale: "fr-FR",
    numbers: "as-written",
    voices: [eleven(0.06, 7)],
    checks: ["timing", "numbers", "names", "glossary", "dropped-words", "audio"],
    off: [meaningOff],
    cleanTakes: [
      { check: "dropped-words", failed: 0, of: 7 },
      { check: "names", failed: 1, of: 5 },
    ],
    humanChecked: null,
  },
  {
    code: "ha",
    name: "Hausa",
    locale: "ha-NG",
    numbers: "as-written",
    voices: [eleven(0.073, 5)],
    checks: ["timing", "numbers", "names", "glossary", "audio"],
    off: [
      meaningOff,
      { check: "dropped-words", why: "It failed 1 of 5 clean takes, so it is off for Hausa." },
    ],
    cleanTakes: [
      { check: "dropped-words", failed: 1, of: 5 },
      { check: "names", failed: 0, of: 2 },
    ],
    humanChecked: null,
  },
];

export const notOffered: NotOffered[] = [
  { code: "ig", name: "Igbo", reason: "The two listeners misheard amounts that were spoken correctly." },
  { code: "pcm", name: "Nigerian Pidgin", reason: "Only one sentence was tested, which isn't enough to trust it." },
  { code: "es", name: "Spanish", reason: "Its wrong-amount test wasn't finished on every voice." },
];

/** What "Try it" opens on. French, while new Yoruba lines have only their backup voice. */
export const tryFirst = "fr";

export const languageByCode = (code: string) => languages.find((l) => l.code === code);
export const languageName = (code: string) =>
  languageByCode(code)?.name ?? notOffered.find((l) => l.code === code)?.name ?? code;
