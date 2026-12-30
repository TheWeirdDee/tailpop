import { policy } from "@/config/policy";
import type { CheckName, CheckResult, Hearing, Measurement, Reason, Verdict } from "@/lib/records";
import { numbersMissing, type Expected } from "./expect";
import { comparable, numbersIn, showNumber } from "./numbers";
import { joinLike, settleTerms, termHeard, wordsHeard } from "./text";

export const reasonFor: Record<CheckName, Reason> = {
  timing: "overrun",
  numbers: "wrong-number",
  names: "wrong-name",
  glossary: "glossary-missing",
  "dropped-words": "words-dropped",
  meaning: "meaning-changed",
  audio: "bad-audio",
};

export function checkTiming(m: Measurement): CheckResult {
  return {
    check: "timing",
    passed: m.speechMs - m.slotMs <= policy.timing.overrunToleranceMs,
    expected: `${m.slotMs} ms`,
    observed: `${m.speechMs} ms`,
  };
}

export function checkAudio(m: Measurement): CheckResult {
  const { minMs, clipDb, silentLufs } = policy.audio;
  const fault =
    m.durationMs < minMs || m.speechMs < minMs
      ? "too short"
      : m.loudnessLufs < silentLufs
        ? "silent"
        : m.peakDb > clipDb
          ? "clipped"
          : null;
  return { check: "audio", passed: fault === null, expected: "clear speech", observed: fault ?? "clear speech" };
}

/** A lone "thousand" means the count after it wasn't readable, so no amount is claimed. */
const unclear = (heard: number | undefined, wanted = 0) => heard === undefined || (heard === 1000 && wanted > 1000);

export function checkNumbers(e: Expected, transcript: string): CheckResult {
  const missing = numbersMissing(e.language, e.numbers, transcript);
  const left = numbersIn(e.language, transcript);
  for (const n of [...e.numbers, ...numbersIn(e.language, e.written)]) {
    const at = left.indexOf(n);
    if (at >= 0) left.splice(at, 1);
  }
  if (missing.length === 0 && left.length > 0)
    return { check: "numbers", passed: false, expected: "no other number", observed: left.map(showNumber).join(", ") };
  const nearest = missing.map(
    (n) => [...left].sort((a, b) => Math.abs(Math.log(a / n)) - Math.abs(Math.log(b / n)))[0],
  );
  return {
    check: "numbers",
    passed: missing.length === 0,
    expected: (missing.length ? missing : e.numbers).map(showNumber).join(", "),
    observed: missing.length
      ? nearest.map((n, i) => (unclear(n, missing[i]) ? "no clear number" : showNumber(n ?? 0))).join(", ")
      : e.numbers.map(showNumber).join(", "),
  };
}

function checkTerms(check: "names" | "glossary", e: Expected, transcript: string): CheckResult {
  const terms = check === "names" ? e.names : e.glossary;
  const missing = terms.filter((t) => !termHeard(t.written, transcript));
  return {
    check,
    passed: missing.length === 0,
    expected: (missing.length ? missing : terms).map((t) => t.written).join(", "),
    observed: missing.length ? "not heard" : terms.map((t) => t.written).join(", "),
  };
}

export function checkWords(e: Expected, transcript: string, floor: number = policy.wordsHeardFloor): CheckResult {
  const written = comparable(e.language, e.written);
  const heard = settleTerms(comparable(e.language, transcript), e.names.map((n) => n.written));
  const share = wordsHeard(joinLike(written, heard), joinLike(heard, written));
  return {
    check: "dropped-words",
    passed: share >= floor,
    expected: `${Math.round(floor * 100)}% of words`,
    observed: `${Math.round(share * 100)}% of words`,
  };
}

/** Where the dropped-words check is off, a take that is mostly unlike its script still fails. */
export function textChecks(e: Expected, transcript: string, on: readonly CheckName[]): CheckResult[] {
  const checks = [
    checkNumbers(e, transcript),
    checkTerms("names", e, transcript),
    checkTerms("glossary", e, transcript),
    checkWords(e, transcript),
  ].filter((c) => on.includes(c.check) && (c.expected !== "" || !c.passed));
  if (on.includes("dropped-words")) return checks;
  const rough = checkWords(e, transcript, policy.wordsHeardLeast);
  return rough.passed ? checks : [...checks, rough];
}

export const soundChecks = (m: Measurement, on: readonly CheckName[]) =>
  [checkAudio(m), checkTiming(m)].filter((c) => on.includes(c.check));

const reasonsOf = (checks: CheckResult[]) => [
  ...new Set(checks.filter((c) => !c.passed).map((c) => reasonFor[c.check])),
];

export interface JudgeInput {
  takeId: string;
  expected: Expected;
  measurement: Measurement;
  hearings: Pick<Hearing, "transcript">[];
  on: readonly CheckName[];
  off: { check: CheckName; why: string }[];
}

/** Code decides. Two listeners that disagree are doubt about the listener, not proof against the voice. */
export function judge({ takeId, expected, measurement, hearings, on, off }: JudgeInput): Verdict {
  const sound = soundChecks(measurement, on);
  const heard = hearings.map((h) => textChecks(expected, h.transcript, on));
  const first = heard[0] ?? [];
  const second = heard[1];
  const firstFailed = first.some((c) => !c.passed);
  const secondFailed = second?.some((c) => !c.passed) ?? firstFailed;
  const disagree = second !== undefined && firstFailed !== secondFailed;
  const soundReasons = reasonsOf(sound);
  const checks = [...sound, ...(firstFailed || !second ? first : second)];
  const textReasons = disagree ? [] : [...new Set([...reasonsOf(first), ...reasonsOf(second ?? [])])];
  const reasons = [...soundReasons, ...textReasons];
  return {
    takeId,
    outcome: reasons.length > 0 ? "rejected" : disagree ? "listeners-disagree" : "passed",
    reasons: reasons.length > 0 ? reasons : disagree ? reasonsOf([...first, ...(second ?? [])]) : [],
    checks,
    skipped: off,
  };
}
