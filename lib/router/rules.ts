import { policy } from "@/config/policy";
import type { Reason, RetakePlan, RuleId, Verdict } from "@/lib/records";

export const rules: Record<RuleId, { when: string; next: string }> = {
  R1: { when: "a line starts", next: "use the first voice for the language" },
  R2: { when: "the text check fails", next: "write a new draft, with the failed checks named" },
  R3: { when: "over its slot by 8 percent or less", next: "tighten the take, then listen again" },
  R4: { when: "over its slot by more than 8 percent", next: "reword shorter" },
  R5: { when: "wrong number", next: "write the number out in words" },
  R6: { when: "a name or glossary term came out wrong", next: "respell the term" },
  R7: { when: "words dropped, or a number already in words came out wrong", next: "record the same text again" },
  R8: { when: "the same reason twice on one voice", next: "switch to the next voice" },
  R9: { when: "the listeners disagree", next: "record one clean take of the same text" },
  R10: { when: "a provider fails or is over its limit", next: "wait and ask again, then switch voice or hand the line to a person" },
  R11: { when: "the take limit is reached", next: "hand the line to a person" },
  R12: { when: "a spend limit is reached", next: "stop starting steps" },
};

export type NextStep = RetakePlan["kind"] | "keep" | "person" | "stop";

export interface Situation {
  verdict: Verdict;
  overrunMs: number;
  slotMs: number;
  takeNumber: number;
  takeLimit: number;
  /** Lead reasons of earlier takes on this same voice. */
  earlierReasons: Reason[];
  earlierDisagreements: number;
  hasNextVoice: boolean;
  spokenHasDigits: boolean;
  respellingsUsed: number;
}

export interface Decision {
  rule: RuleId;
  next: NextStep;
  reason: Reason | null;
  measured: Record<string, string | number | boolean>;
}

/** Content faults come before timing: a take that says the wrong thing isn't worth tightening. */
const order: Reason[] = [
  "provider-unavailable",
  "bad-audio",
  "wrong-number",
  "wrong-name",
  "glossary-missing",
  "words-dropped",
  "meaning-changed",
  "overrun",
];

export const leadReason = (reasons: readonly Reason[]) => order.find((r) => reasons.includes(r)) ?? null;

export function decide(s: Situation): Decision {
  const { verdict, overrunMs, slotMs } = s;
  const over = overrunMs / slotMs;
  const lead = leadReason(verdict.reasons);
  const measured: Decision["measured"] = {
    take: s.takeNumber,
    takeLimit: s.takeLimit,
    overrunMs,
    overrunShare: Number(over.toFixed(3)),
    ...Object.fromEntries(
      verdict.checks.filter((c) => !c.passed).map((c) => [c.check, `heard ${c.observed}, expected ${c.expected}`]),
    ),
  };
  const go = (rule: RuleId, next: NextStep): Decision => ({ rule, next, reason: lead, measured });

  if (verdict.outcome === "passed") return go("R1", "keep");
  if (s.takeNumber >= s.takeLimit) return go("R11", "person");
  if (verdict.outcome === "listeners-disagree") {
    if (s.earlierDisagreements === 0) return go("R9", "clean-retake");
    return s.hasNextVoice ? go("R8", "switch-voice") : go("R11", "person");
  }
  if (lead === "overrun" && over <= policy.timing.fitCeiling - 1) return go("R3", "fit");
  if (lead && s.earlierReasons.includes(lead) && s.hasNextVoice) return go("R8", "switch-voice");
  switch (lead) {
    case "overrun":
      return go("R4", "reword-shorter");
    case "wrong-number":
      return s.spokenHasDigits ? go("R5", "number-in-words") : go("R7", "same-text");
    case "wrong-name":
    case "glossary-missing":
      return s.respellingsUsed < policy.respellingsPerLine ? go("R6", "respell") : go("R7", "same-text");
    default:
      return go("R7", "same-text");
  }
}
