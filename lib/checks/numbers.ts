import { fold, shorten } from "./text";

type Say = (n: number) => string;

const yoUnits = ["", "kan", "méjì", "mẹ́ta", "mẹ́rin", "márùn-ún", "mẹ́fà", "méje", "mẹ́jọ", "mẹ́sàn-án", "mẹ́wàá"];
const yoTens = ["", "", "ogún", "ọgbọ̀n", "ogójì", "àádọ́ta", "ọgọ́ta", "àádọ́rin", "ọgọ́rin", "àádọ́rùn-ún", "ọgọ́rùn-ún"];
const yoAdd = ["", "", "lélógún", "lélọ́gbọ̀n", "lélógójì", "léláàádọ́ta", "lélọ́gọ́ta", "léláàádọ́rin", "lélọ́gọ́rin", "léláàádọ́rùn-ún"];
const yoLess = ["", "", "dínlógún", "dínlọ́gbọ̀n", "dínlógójì", "dínláàádọ́ta", "dínlọ́gọ́ta", "dínláàádọ́rin", "dínlọ́gọ́rin", "dínláàádọ́rùn-ún", "dínlọ́gọ́rùn-ún"];
const yoStem = ["", "mọ́kàn", "méjì", "mẹ́tà", "mẹ́rìn", "márùn"];
const yoHundreds = ["", "ọgọ́rùn-ún", "igba", "ọ̀ọ́dúnrún", "irinwó", "ẹ̀ẹ́dẹ́gbẹ̀ta", "ẹgbẹ̀ta", "ẹ̀ẹ́dẹ́gbẹ̀rin", "ẹgbẹ̀rin", "ẹ̀ẹ́dẹ́gbẹ̀rún"];

const yoruba: Say = (n) => {
  if (n >= 1000) {
    const rest = n % 1000;
    return `ẹgbẹ̀rún ${yoruba(Math.floor(n / 1000))}${rest ? ` àti ${yoruba(rest)}` : ""}`;
  }
  if (n >= 100) return `${yoHundreds[Math.floor(n / 100)]}${n % 100 ? ` àti ${yoruba(n % 100)}` : ""}`;
  if (n <= 10) return yoUnits[n] ?? "";
  if (n <= 14) return `${["", "mọ́kàn", "méjì", "mẹ́tà", "mẹ́rìn"][n - 10]}lá`;
  if (n === 15) return "mẹ́ẹ̀ẹ́dógún";
  if (n === 25) return "mẹ́ẹ̀ẹ́dọ́gbọ̀n";
  const tens = Math.floor(n / 10);
  const unit = n % 10;
  if (unit === 0) return yoTens[tens] ?? "";
  return unit <= 4 ? `${yoStem[unit]}${yoAdd[tens]}` : `${yoStem[10 - unit]}${yoLess[tens + 1]}`;
};

const haUnits = ["", "ɗaya", "biyu", "uku", "huɗu", "biyar", "shida", "bakwai", "takwas", "tara", "goma"];
const haTens = ["", "", "ashirin", "talatin", "arba'in", "hamsin", "sittin", "saba'in", "tamanin", "casa'in"];

const hausa: Say = (n) => {
  if (n >= 1000) {
    const rest = n % 1000;
    return `dubu ${hausa(Math.floor(n / 1000))}${rest ? ` da ${hausa(rest)}` : ""}`;
  }
  if (n >= 100) {
    const h = Math.floor(n / 100);
    return `ɗari${h > 1 ? ` ${haUnits[h]}` : ""}${n % 100 ? ` da ${hausa(n % 100)}` : ""}`;
  }
  if (n <= 10) return haUnits[n] ?? "";
  if (n < 20) return `goma sha ${haUnits[n - 10]}`;
  return `${haTens[Math.floor(n / 10)]}${n % 10 ? ` da ${haUnits[n % 10]}` : ""}`;
};

const frLow = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(" ");
const frTens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

const french: Say = (n) => {
  if (n >= 1000) {
    const k = Math.floor(n / 1000);
    return `${k > 1 ? `${french(k)} ` : ""}mille${n % 1000 ? ` ${french(n % 1000)}` : ""}`;
  }
  if (n >= 100) {
    const h = Math.floor(n / 100);
    return `${h > 1 ? `${frLow[h]} ` : ""}cent${h > 1 && n % 100 === 0 ? "s" : ""}${n % 100 ? ` ${french(n % 100)}` : ""}`;
  }
  if (n < 20) return frLow[n] ?? "";
  const tens = Math.floor(n / 10);
  const rest = tens === 7 || tens === 9 ? (n % 10) + 10 : n % 10;
  if (rest === 0) return tens === 8 ? "quatre-vingts" : (frTens[tens] ?? "");
  return (rest === 1 || rest === 11) && tens < 8
    ? `${frTens[tens]} et ${frLow[rest]}`
    : `${frTens[tens]}-${frLow[rest]}`;
};

const enLow = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const enTens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const english: Say = (n) => {
  if (n >= 1000) return `${english(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${n % 1000 < 100 ? "and " : ""}${english(n % 1000)}` : ""}`;
  if (n >= 100) return `${enLow[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${english(n % 100)}` : ""}`;
  if (n < 20) return enLow[n] ?? "";
  return `${enTens[Math.floor(n / 10)]}${n % 10 ? `-${enLow[n % 10]}` : ""}`;
};

interface Grammar {
  say: Say;
  thousand: string;
  /** True where the word for thousand comes before its count, as in Yoruba and Hausa. */
  thousandFirst: boolean;
  and: string[];
  /** Words that also mean something else, so they never count as a number on their own. */
  loose: string[];
  extra: Record<string, number>;
}

const grammars: Record<string, Grammar> = {
  yo: { say: yoruba, thousand: "egberun", thousandFirst: true, and: ["ati"], loose: ["kan", "igba", "ogun", "ogbon"], extra: { eji: 2, eta: 3 } },
  ha: { say: hausa, thousand: "dubu", thousandFirst: true, and: ["da"], loose: ["daya", "tara"], extra: { metan: 200 } },
  fr: { say: french, thousand: "mille", thousandFirst: false, and: ["et"], loose: ["un", "une", "neuf"], extra: { une: 1 } },
  en: { say: english, thousand: "thousand", thousandFirst: false, and: ["and"], loose: ["one"], extra: {} },
};

const singular = (language: string, tokens: string[]) =>
  language === "yo" ? tokens.map(shorten) : language === "fr" ? tokens.map((t) => (t === "cents" ? "cent" : t === "vingts" ? "vingt" : t)) : tokens;

const phraseCache = new Map<string, Map<string, number>>();

function phrases(language: string, g: Grammar) {
  const known = phraseCache.get(language);
  if (known) return known;
  const map = new Map<string, number>();
  for (let n = 1; n < 1000; n++) {
    const tokens = singular(language, fold(g.say(n)));
    map.set(tokens.join(" "), n);
    if (language === "ha" && n > 10 && n < 20) map.set(tokens.slice(1).join(" "), n);
    if (language === "yo" && n < 100) {
      const first = tokens[0] ?? "";
      if (first.startsWith("m") && n > 1) map.set([`k${first.slice(1)}`, ...tokens.slice(1)].join(" "), n);
    }
  }
  for (const [word, n] of Object.entries(g.extra)) map.set(word, n);
  phraseCache.set(language, map);
  return map;
}

interface Found {
  value: number;
  from: number;
  to: number;
  loose: boolean;
}

function find(language: string, tokens: string[]): Found[] {
  const g = grammars[language];
  const map = g ? phrases(language, g) : new Map<string, number>();
  const small = (i: number): Found | null => {
    for (let n = Math.min(8, tokens.length - i); n > 0; n--) {
      const text = tokens.slice(i, i + n).join(" ");
      const value = map.get(text);
      if (value !== undefined)
        return { value, from: i, to: i + n, loose: g?.loose.includes(text) ?? false };
    }
    return null;
  };
  const out: Found[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i] ?? "";
    if (/^\d+$/.test(token)) {
      out.push({ value: Number(token), from: i, to: i + 1, loose: false });
      i++;
      continue;
    }
    let hit: Found | null = null;
    if (g && token === g.thousand) {
      const count = g.thousandFirst ? small(i + 1) : null;
      hit = { value: (count?.value ?? 1) * 1000, from: i, to: count?.to ?? i + 1, loose: false };
    } else {
      hit = small(i);
      if (g && hit && !g.thousandFirst && tokens[hit.to] === g.thousand)
        hit = { value: hit.value * 1000, from: i, to: hit.to + 1, loose: false };
    }
    if (g && hit && hit.value >= 1000 && hit.value % 1000 === 0) {
      const joined = g.and.includes(tokens[hit.to] ?? "") ? hit.to + 1 : hit.to;
      const rest = small(joined);
      if (rest && (joined > hit.to || !g.thousandFirst))
        hit = { value: hit.value + rest.value, from: hit.from, to: rest.to, loose: false };
    }
    if (hit) {
      out.push(hit);
      i = hit.to;
    } else i++;
  }
  return out;
}

const tokensOf = (language: string, text: string) => singular(language, fold(text));

/** Every quantity in a text, whether it is written in digits or in words. */
export const numbersIn = (language: string, text: string): number[] =>
  find(language, tokensOf(language, text))
    .filter((f) => !f.loose)
    .map((f) => f.value);

/** Words that can be a number or something else, as "neuf" is nine or new. They can confirm a number, never contradict one. */
export const maybeNumbers = (language: string, text: string): number[] =>
  find(language, tokensOf(language, text))
    .filter((f) => f.loose)
    .map((f) => f.value);

const times: Record<string, [string, number][]> = { yo: [["lẹ́ẹ̀kan", 1], ["lẹ́ẹ̀mejì", 2], ["lẹ́ẹ̀mẹta", 3]] };

/** "Once", "twice" and "three times", where a language says them in one word that isn't a number. */
export function timesIn(language: string, text: string): number[] {
  const tokens = tokensOf(language, text);
  return (times[language] ?? []).flatMap(([word, n]) => tokens.filter((t) => t === tokensOf(language, word)[0]).map(() => n));
}

/** Words with each spoken number collapsed to digits, so "2011" and its spoken form compare equal. */
export function comparable(language: string, text: string): string[] {
  const tokens = tokensOf(language, text);
  const out: string[] = [];
  let i = 0;
  for (const f of find(language, tokens)) {
    if (f.loose) continue;
    out.push(...tokens.slice(i, f.from), String(f.value));
    i = f.to;
  }
  return [...out, ...tokens.slice(i)];
}

export const canSay = (language: string, n: number) =>
  language in grammars && Number.isInteger(n) && n > 0 && n < 1_000_000;

export const sayNumber = (language: string, n: number) => grammars[language]?.say(n) ?? String(n);

const yorubaOrdinal = (n: number) =>
  n === 1 ? "kìíní" : `k${sayNumber("yo", n).slice(1)}`.normalize("NFD").replace(/^(k\p{L}\u0323?)\u0301/u, "$1").normalize("NFC");

const digits = /\d{1,3}(?:[,\u00a0\u202f ]\d{3})+(?!\d)|\d+/g;

/** Rewrites every digit group as words. Yoruba dates take the ordinal, as in "ọjọ́ kẹrìnlá". */
export const inWords = (language: string, text: string): string =>
  text.normalize("NFC").replace(digits, (raw, at: number, whole: string) => {
    const n = Number(raw.replace(/\D/g, ""));
    if (!canSay(language, n)) return raw;
    const day = language === "yo" && n <= 31 && fold(whole.slice(0, at)).at(-1) === "ojo";
    return day ? yorubaOrdinal(n) : sayNumber(language, n);
  });

export const hasDigits = (text: string) => /\d/.test(text);

/** The digit groups of a text with their spoken form, used when a spoken number is learned. */
export const digitGroups = (text: string) => [...text.matchAll(digits)].map((m) => m[0]);

export const showNumber = (n: number) =>
  n >= 1900 && n <= 2099 ? String(n) : n.toLocaleString("en-US");
