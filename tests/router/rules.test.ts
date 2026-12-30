import { describe, expect, it } from "vitest";
import { languages } from "@/config/languages";
import type { Reason, Verdict } from "@/lib/records";
import { decide, rules, type Situation } from "@/lib/router/rules";
import { backTranslatorFor, listenersFor } from "@/lib/router/routes";

const verdict = (outcome: Verdict["outcome"], reasons: Reason[] = []): Verdict => ({
  takeId: "t", outcome, reasons, checks: [], skipped: [],
});
const at = (over: Partial<Situation>): Situation => ({
  verdict: verdict("rejected", ["wrong-number"]), overrunMs: 0, slotMs: 4000, takeNumber: 1, takeLimit: 4,
  earlierReasons: [], earlierDisagreements: 0, hasNextVoice: true, spokenHasDigits: true, respellingsUsed: 0, ...over,
});

describe("router", () => {
  it.each<[string, Partial<Situation>, string, string]>([
    ["keeps a passed take", { verdict: verdict("passed") }, "R1", "keep"],
    ["tightens a small overrun", { verdict: verdict("rejected", ["overrun"]), overrunMs: 300 }, "R3", "fit"],
    ["rewords a large overrun", { verdict: verdict("rejected", ["overrun"]), overrunMs: 400 }, "R4", "reword-shorter"],
    ["writes a wrong number in words", {}, "R5", "number-in-words"],
    ["respells a wrong name", { verdict: verdict("rejected", ["wrong-name"]) }, "R6", "respell"],
    ["stops respelling after two", { verdict: verdict("rejected", ["wrong-name"]), respellingsUsed: 2 }, "R7", "same-text"],
    ["repeats when words were dropped", { verdict: verdict("rejected", ["words-dropped"]) }, "R7", "same-text"],
    ["switches voice on a repeated reason", { earlierReasons: ["wrong-number"] }, "R8", "switch-voice"],
    ["retakes once when listeners disagree", { verdict: verdict("listeners-disagree") }, "R9", "clean-retake"],
    ["hands over at the take limit", { takeNumber: 4 }, "R11", "person"],
    ["fixes the content before the timing", { verdict: verdict("rejected", ["overrun", "wrong-number"]), overrunMs: 900 }, "R5", "number-in-words"],
  ])("%s", (_, situation, rule, next) => {
    expect(decide(at(situation))).toMatchObject({ rule, next });
  });

  it("records the values behind a decision", () => {
    const d = decide(at({ verdict: verdict("rejected", ["overrun"]), overrunMs: 400 }));
    expect(d.measured).toMatchObject({ overrunMs: 400, overrunShare: 0.1, take: 1 });
    expect(Object.keys(rules)).toHaveLength(12);
  });

  it("keeps voices, listeners and translators on different providers", () => {
    for (const voice of languages.flatMap((l) => l.voices)) {
      const pair = listenersFor(voice.provider);
      expect(pair.first.provider).not.toBe(voice.provider);
      expect(pair.second.provider).not.toBe(pair.first.provider);
      expect(pair.secondSharesVoice).toBe(voice.provider === "elevenlabs");
    }
    for (const t of ["google", "spitch", "supplied"] as const) expect(backTranslatorFor(t).provider).not.toBe(t);
  });
});
