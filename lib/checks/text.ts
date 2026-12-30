/** Comparison form: no case, punctuation or combining marks. Tone is never judged here. */
export const fold = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ɗ/g, "d")
    .replace(/ƙ/g, "k")
    .replace(/ɓ/g, "b")
    .replace(/œ/g, "oe")
    .replace(/(\d)[,.\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);

/** Listeners write long Yoruba vowels as one letter or two, "àádọ́ta" or "àdọ́ta". Both are the same word. */
export const shorten = (word: string) => word.replace(/([aeiou])\1+/g, "$1");

export function edits(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        (row[j] ?? 0) + 1,
        (next[j - 1] ?? 0) + 1,
        (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** Which tokens of `a` survive, in order, in `b`. */
export function kept(a: readonly string[], b: readonly string[]): boolean[] {
  const width = b.length + 1;
  const m = new Uint16Array((a.length + 1) * width);
  const at = (i: number, j: number) => m[i * width + j] ?? 0;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      m[i * width + j] =
        a[i - 1] === b[j - 1] ? at(i - 1, j - 1) + 1 : Math.max(at(i - 1, j), at(i, j - 1));
  const out = a.map(() => false);
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      out[i - 1] = true;
      i--;
      j--;
    } else if (at(i - 1, j) >= at(i, j - 1)) i--;
    else j--;
  }
  return out;
}

export const wordsHeard = (written: readonly string[], heard: readonly string[]) =>
  written.length === 0 ? 1 : kept(written, heard).filter(Boolean).length / written.length;

/** Spelling of a name as it sounds: "Wọ́n gàárì" and "Wangarri" both come close to "Wangari". */
const sound = (tokens: readonly string[]) => tokens.join("").replace(/(\p{L})\1+/gu, "$1");

/** Where a term sits in the heard words. One edit is allowed per six characters, and it may be split over extra words. */
function locate(term: string, heard: readonly string[]): [from: number, to: number] | null {
  const parts = fold(term);
  const target = sound(parts);
  const limit = Math.floor(target.length / 6);
  let best: [number, number] | null = null;
  let least = limit + 1;
  for (let i = 0; i < heard.length; i++)
    for (let n = 1; n <= parts.length + 2 && i + n <= heard.length; n++) {
      const off = edits(target, sound(heard.slice(i, i + n)));
      if (off < least) {
        least = off;
        best = [i, i + n];
      }
    }
  return best;
}

export const termHeard = (term: string, transcript: string): boolean =>
  fold(term).length === 0 || locate(term, fold(transcript)) !== null;

/** Swaps the first heard form of each name for its written form, so one name can't also count as dropped words. */
export function settleTerms(heard: readonly string[], terms: readonly string[]): string[] {
  let out = [...heard];
  for (const term of terms) {
    const at = locate(term, out);
    if (at) out = [...out.slice(0, at[0]), ...fold(term), ...out.slice(at[1])];
  }
  return out;
}

/** Joins neighbours that the other text writes as one word, as in "yí padà" and "yípadà". */
export function joinLike(tokens: readonly string[], other: readonly string[]): string[] {
  const whole = new Set(other);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const pair = `${tokens[i]}${tokens[i + 1] ?? ""}`;
    if (tokens[i + 1] !== undefined && whole.has(pair)) {
      out.push(pair);
      i++;
    } else out.push(tokens[i] ?? "");
  }
  return out;
}

/** Marks the heard words the script doesn't have, for display. It forgives what the checks forgive. */
export function markMissing(text: string, script: string, names: readonly string[] = []): { word: string; missing: boolean }[] {
  const words = text.split(/\s+/).filter(Boolean);
  const tokens = words.map((w) => shorten(fold(w).join("")));
  const known = script.split(/\s+/).map((w) => shorten(fold(w).join(""))).filter(Boolean);
  const flags = kept(tokens, [...joinLike(known, tokens)]);
  const whole = new Set(known);
  tokens.forEach((token, i) => {
    if (whole.has(`${token}${tokens[i + 1] ?? ""}`)) flags[i] = flags[i + 1] = true;
  });
  for (const name of names) {
    const at = locate(name, tokens);
    if (at) flags.fill(true, at[0], at[1]);
  }
  return words.map((word, i) => ({ word, missing: tokens[i] !== "" && !flags[i] }));
}
