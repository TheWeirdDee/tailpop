import { maybeNumbers, numbersIn, timesIn } from "./numbers";
import { edits, fold } from "./text";

export interface Term {
  term: string;
  written: string;
}

export interface Expected {
  language: string;
  written: string;
  slotMs: number;
  numbers: number[];
  names: Term[];
  glossary: Term[];
}

const calendar = new Set(
  "january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday".split(" "),
);

const isLetter = (character: string) => /\p{L}/u.test(character);

/** The word without the marks around it, and without a closing 's. */
function bare(word: string): string {
  const characters = [...word];
  const trimmed = characters.slice(Math.max(0, characters.findIndex(isLetter)), characters.findLastIndex(isLetter) + 1).join("");
  return /['’]s$/.test(trimmed) ? trimmed.slice(0, -2) : trimmed;
}

const words = (text: string) => text.split(/\s+/).map(bare).filter(Boolean);

/** Peoples, languages and feasts are capitalised in English and translated like any other word. */
const translated = /(ish|ese|ican|rian|nian|dian|pean|nyan|aian)$|^(french|dutch|greek|christmas|easter|ramadan|god|bible|quran|internet)$/i;

const capital = (word: string) => /^\p{Lu}/u.test(word);

/** Capitalised English words that also appear, nearly spelled the same, in the translated line. */
export function namesShared(approved: string, written: string): Term[] {
  const target = words(written);
  const found = new Map<string, Term>();
  words(approved).forEach((word, i) => {
    const key = fold(word).join("");
    if (!capital(word) || key.length < 4 || calendar.has(key) || found.has(key)) return;
    const limit = i === 0 ? 0 : Math.floor(key.length / 4);
    const match = target.find((t) => capital(t) && edits(key, fold(t).join("")) <= limit);
    if (match) found.set(key, { term: word, written: match });
  });
  return [...found.values()];
}

/** Names the line can't do without: capitalised, not opening the sentence, not a month or weekday. */
export function namesApproved(approved: string): string[] {
  const all = approved.split(/\s+/);
  return [
    ...new Set(
      all
        .filter((_, i) => i > 0 && !/[.!?:]["”']?$/.test(all[i - 1] ?? ""))
        .flatMap(words)
        .filter((w) => capital(w) && w.length > 2 && !calendar.has(w.toLowerCase()) && !translated.test(w) && w !== w.toUpperCase()),
    ),
  ];
}

export const numbersApproved = (approved: string) => numbersIn("en", approved);

const alsoSays: [RegExp, number][] = [
  [/\b(one|first|once|single)\b/i, 1],
  [/\b(second|twice|both|pair)\b/i, 2],
  [/\bthird\b/i, 3],
  [/\bfourth\b/i, 4],
  [/\bfifth\b/i, 5],
  [/\bsixth\b/i, 6],
  [/\bseventh\b/i, 7],
  [/\beighth\b/i, 8],
  [/\bninth\b/i, 9],
  [/\btenth\b/i, 10],
  [/\bdozens?\b/i, 12],
  [/\bhundreds?\b/i, 100],
  [/\bthousands?\b/i, 1000],
];
const months = "january february march april may june july august september october november december".split(" ");

/** Numbers the English implies without stating: "21st", "1960s", "10km", "fourth", and months, which Yoruba counts. */
const implied = (approved: string): number[] => [
  ...alsoSays.flatMap(([word, n]) => (word.test(approved) ? [n] : [])),
  ...[...approved.matchAll(/(?<!\d)(\d+)\p{L}/gu)].map((m) => Number(m[1])),
  ...months.flatMap((m, i) => (new RegExp(`\\b${m}\\b`, "i").test(approved) ? [i + 1] : [])),
];

/** Numbers of the approved line that a text doesn't have. */
export function numbersMissing(language: string, wanted: readonly number[], text: string): number[] {
  const left = [...numbersIn(language, text), ...maybeNumbers(language, text)];
  return wanted.filter((n) => {
    const at = left.indexOf(n);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

/** Numbers in a translation that the English doesn't have. A translator that adds "4" to "the number of bags" has made it up. */
export function numbersInvented(language: string, approved: string, written: string): number[] {
  const allowed = [...numbersApproved(approved), ...implied(approved)];
  /** A line that already says "twice" in a word has used up the 2 that "twice" allows. */
  for (const n of timesIn(language, written)) {
    const at = allowed.indexOf(n);
    if (at >= 0) allowed.splice(at, 1);
  }
  return numbersIn(language, written).filter((n) => {
    const at = allowed.indexOf(n);
    if (at >= 0) allowed.splice(at, 1);
    return at < 0;
  });
}

const filler = new Set("this that these those with from into them they their there then than when what which will would were have been also very more some your about after before during".split(" "));
const stem = (word: string) => word.replace(/(ying|ies|ied|y|ing|ed|es|s)$/, "");
const content = (text: string) => new Set(fold(text).filter((w) => w.length > 3 && !filler.has(w) && !/\d/.test(w)).map(stem));

/**
 * Words of the approved line that the full draft carried into English and the shorter one no longer does.
 * Comparing two back-translations leaves out words the back-translator always phrases differently.
 */
export function lostWords(approved: string, before: string, after: string): string[] {
  const had = content(before);
  const has = content(after);
  return [...content(approved)].filter((w) => had.has(w) && !has.has(w));
}

const residue = [
  /^\s*(chatgpt|gemini|assistant|ai|claude|model|system|user)\s*(said)?\s*:/i,
  /\b(as an ai|language model|here(?:'|’)s (?:the|your) translation|here is the translation|sure[,!]|certainly[,!])/i,
  /```|<\/?[a-z][^<>]*>|\*\*/i,
  /\b(translation|note|explanation)\s*:/i,
];

/** Assistant boilerplate that must never be voiced. */
export const chatResidue = (text: string) => residue.map((r) => text.match(r)?.[0]).find(Boolean) ?? null;
