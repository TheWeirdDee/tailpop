import { describe, expect, it } from "vitest";
import { records } from "@/lib/records";

const now = "2026-12-29T09:00:00.000Z";
const measurement = {
  durationMs: 3600, speechMs: 3400, leadSilenceMs: 80, tailSilenceMs: 120,
  loudnessLufs: -17.2, peakDb: -2.1, slotMs: 3600, overrunMs: 0,
};
const check = { check: "timing", passed: true, expected: "3600", observed: "3400" };

const valid: Record<keyof typeof records, Record<string, unknown>> = {
  Draft: {
    id: "d1", unitId: "u1", attempt: 1, translator: { provider: "google", model: "m" },
    written: "a", spoken: "a", glossaryUsed: [], numbersRendered: ["2500"], namesRendered: [], budgetChars: 60,
    backTranslation: null, createdAt: now,
  },
  Measurement: measurement,
  Take: {
    id: "t1", unitId: "u1", draftId: "d1", number: 1, lane: "run",
    voice: { provider: "elevenlabs", model: "m", voiceId: "v" }, spoken: "a",
    audioUrl: "https://example.com/t1.mp3", tempo: 1, reusedFrom: null, measurement, createdAt: now,
  },
  Hearing: {
    id: "h1", takeId: "t1", listener: { provider: "google", model: "m" },
    sharesProviderWithVoice: false, transcript: "a", detectedLanguage: null,
    backTranslation: "a", numbersHeard: [], namesHeard: [],
  },
  Verdict: { takeId: "t1", outcome: "passed", reasons: [], checks: [check], skipped: [] },
  RetakePlan: { rule: "R4", kind: "reword-shorter", writtenText: "a", spokenText: "a", respellings: [] },
  RouteDecision: {
    id: "r1", unitId: "u1", takeId: "t1", rule: "R4", next: "reword shorter", route: null,
    measured: { overrunMs: 400 }, createdAt: now,
  },
  ToolCall: {
    id: "c1", runId: "run1", unitId: null, tool: "probe", provider: "ffprobe", model: null,
    inputRef: "t1", outputRef: null, startedAt: now, finishedAt: now, costUsd: 0,
    costBasis: "none", requestId: null, status: "ok",
  },
  GuardrailEvent: {
    id: "g1", rule: "G9", runId: null, line: 7, language: null, reason: "overlap", createdAt: now,
  },
  DictionaryEntry: {
    id: "e1", workspaceId: "w1", term: "Kano", kind: "name", language: "ha", written: "Kano",
    spoken: "Kaa-no", source: { type: "learned", runId: "run1", line: 14, take: 3 },
    confirmedBy: "Machine", uses: 0,
  },
  Review: {
    id: "v1", runId: "run1", language: "ha", line: 1, takeId: "t1", reviewer: "A",
    answer: "wrong", wrongAbout: ["number"], note: "", createdAt: now,
  },
};

const names = Object.keys(records) as (keyof typeof records)[];

describe("records", () => {
  it.each(names)("%s accepts a whole record", (name) => {
    expect(records[name].safeParse(valid[name]).success).toBe(true);
  });

  it.each(names)("%s rejects a record with any field missing", (name) => {
    for (const field of Object.keys(valid[name])) {
      const broken = { ...valid[name] };
      delete broken[field];
      expect(records[name].safeParse(broken).success, `${name}.${field}`).toBe(false);
    }
  });

  it("refuses a passed verdict that carries a failed check", () => {
    const verdict = { ...valid.Verdict, checks: [{ ...check, passed: false }] };
    expect(records.Verdict.safeParse(verdict).success).toBe(false);
  });

  it("refuses a rejection without a reason", () => {
    expect(records.Verdict.safeParse({ ...valid.Verdict, outcome: "rejected" }).success).toBe(false);
  });

  it("refuses a take that isn't served over https", () => {
    for (const audioUrl of ["javascript:alert(1)", "http://example.com/a.flac"]) {
      expect(records.Take.safeParse({ ...valid.Take, audioUrl }).success).toBe(false);
    }
  });
});
