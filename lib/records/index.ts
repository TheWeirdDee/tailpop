import { z } from "zod";

const id = z.string().min(1);
const at = z.iso.datetime();
const ms = z.number().int();
const language = z.string().min(2);
const usd = z.number().nonnegative();

export const Provider = z.enum(["google", "elevenlabs", "spitch", "supplied"]);

export const Route = z.object({ provider: Provider, model: z.string().min(1) });

export const Reason = z.enum([
  "overrun",
  "wrong-number",
  "wrong-name",
  "glossary-missing",
  "words-dropped",
  "meaning-changed",
  "bad-audio",
  "chat-residue",
  "provider-unavailable",
  "take-limit",
  "spend-limit",
]);

export const CheckName = z.enum([
  "timing",
  "numbers",
  "names",
  "glossary",
  "dropped-words",
  "meaning",
  "audio",
]);

export const RuleId = z.enum([
  "R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11", "R12",
]);

export const GuardrailId = z.enum([
  "G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9", "G10",
]);

export const LineState = z.enum([
  "queued",
  "drafting",
  "voicing",
  "measuring",
  "listening",
  "relistening",
  "deciding",
  "passed",
  "needs-person",
  "approved-by-person",
]);

export const Draft = z.object({
  id,
  unitId: id,
  attempt: z.number().int().positive(),
  translator: Route,
  written: z.string().min(1),
  spoken: z.string().min(1),
  glossaryUsed: z.array(z.string()),
  numbersRendered: z.array(z.string()),
  namesRendered: z.array(z.object({ term: z.string().min(1), written: z.string().min(1) })),
  budgetChars: z.number().int().positive(),
  backTranslation: z.string().nullable(),
  createdAt: at,
});

export const Measurement = z.object({
  durationMs: ms,
  speechMs: ms,
  leadSilenceMs: ms,
  tailSilenceMs: ms,
  loudnessLufs: z.number(),
  peakDb: z.number(),
  slotMs: ms,
  overrunMs: ms,
});

export const Take = z.object({
  id,
  unitId: id,
  draftId: id,
  number: z.number().int().positive(),
  lane: z.enum(["run", "visitor"]),
  voice: Route.extend({ voiceId: z.string().min(1) }),
  spoken: z.string().min(1),
  audioUrl: z.url({ protocol: /^https$/ }),
  tempo: z.number().min(1).max(1.08),
  reusedFrom: z.string().nullable(),
  measurement: Measurement.nullable(),
  createdAt: at,
});

export const Hearing = z.object({
  id,
  takeId: id,
  listener: Route,
  sharesProviderWithVoice: z.boolean(),
  transcript: z.string(),
  detectedLanguage: z.string().nullable(),
  backTranslation: z.string(),
  numbersHeard: z.array(z.string()),
  namesHeard: z.array(z.string()),
});

export const CheckResult = z.object({
  check: CheckName,
  passed: z.boolean(),
  expected: z.string(),
  observed: z.string(),
});

export const SkippedCheck = z.object({ check: CheckName, why: z.string().min(1) });

export const Verdict = z
  .object({
    takeId: id,
    outcome: z.enum(["passed", "rejected", "listeners-disagree"]),
    reasons: z.array(Reason),
    checks: z.array(CheckResult),
    skipped: z.array(SkippedCheck),
  })
  .refine((v) => v.outcome !== "passed" || v.checks.every((c) => c.passed), {
    message: "A passed verdict can't carry a failed check",
  })
  .refine((v) => v.outcome !== "rejected" || v.reasons.length > 0, {
    message: "A rejected verdict needs a reason",
  });

export const RetakePlan = z.object({
  rule: RuleId,
  kind: z.enum([
    "redraft",
    "fit",
    "reword-shorter",
    "number-in-words",
    "respell",
    "same-text",
    "switch-voice",
    "clean-retake",
  ]),
  writtenText: z.string().nullable(),
  spokenText: z.string().nullable(),
  respellings: z.array(z.object({ term: z.string().min(1), spoken: z.string().min(1) })),
});

export const RouteDecision = z.object({
  id,
  unitId: id,
  takeId: id.nullable(),
  rule: RuleId,
  next: z.string().min(1),
  route: Route.nullable(),
  measured: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  createdAt: at,
});

export const ToolName = z.enum([
  "translate",
  "backTranslate",
  "synthesize",
  "probe",
  "silence",
  "loudness",
  "fit",
  "transcribe",
  "assemble",
  "store",
]);

export const ToolCall = z.object({
  id,
  runId: id,
  unitId: id.nullable(),
  tool: ToolName,
  provider: z.string().min(1),
  model: z.string().nullable(),
  inputRef: z.string(),
  outputRef: z.string().nullable(),
  startedAt: at,
  finishedAt: at,
  costUsd: usd,
  costBasis: z.enum(["reported", "estimated", "none"]),
  requestId: z.string().nullable(),
  status: z.enum(["ok", "error", "timeout", "rate-limited"]),
});

export const GuardrailEvent = z.object({
  id,
  rule: GuardrailId,
  runId: id.nullable(),
  line: z.number().int().positive().nullable(),
  language: language.nullable(),
  reason: z.string().min(1),
  createdAt: at,
});

export const Term = z.object({
  term: z.string().min(1),
  kind: z.enum(["name", "glossary", "keep"]),
  written: z.string().min(1),
  spoken: z.string().nullable(),
});

export const DictionaryEntry = z.object({
  id,
  workspaceId: id,
  term: z.string().min(1),
  kind: z.enum(["name", "glossary", "keep"]),
  language,
  written: z.string().min(1),
  spoken: z.string().nullable(),
  source: z.discriminatedUnion("type", [
    z.object({ type: z.literal("uploaded") }),
    z.object({
      type: z.literal("learned"),
      runId: id,
      line: z.number().int(),
      take: z.number().int(),
    }),
  ]),
  confirmedBy: z.string().min(1),
  uses: z.number().int().nonnegative(),
});

export const Review = z
  .object({
    id,
    runId: id,
    language,
    line: z.number().int().positive(),
    takeId: id,
    reviewer: z.string().min(1),
    answer: z.enum(["right", "wrong", "not-sure"]),
    wrongAbout: z.array(z.enum(["number", "name", "word", "tone", "meaning"])),
    note: z.string().max(1000),
    createdAt: at,
  })
  .refine((r) => r.answer === "wrong" || r.wrongAbout.length === 0, {
    message: "Only a wrong answer can say what is wrong",
  });

export const records = {
  Draft,
  Take,
  Hearing,
  Measurement,
  Verdict,
  RetakePlan,
  RouteDecision,
  ToolCall,
  GuardrailEvent,
  DictionaryEntry,
  Review,
} as const;

export type Provider = z.infer<typeof Provider>;
export type Route = z.infer<typeof Route>;
export type Reason = z.infer<typeof Reason>;
export type CheckName = z.infer<typeof CheckName>;
export type RuleId = z.infer<typeof RuleId>;
export type GuardrailId = z.infer<typeof GuardrailId>;
export type LineState = z.infer<typeof LineState>;
export type Draft = z.infer<typeof Draft>;
export type Measurement = z.infer<typeof Measurement>;
export type Take = z.infer<typeof Take>;
export type Hearing = z.infer<typeof Hearing>;
export type CheckResult = z.infer<typeof CheckResult>;
export type Verdict = z.infer<typeof Verdict>;
export type RetakePlan = z.infer<typeof RetakePlan>;
export type RouteDecision = z.infer<typeof RouteDecision>;
export type ToolName = z.infer<typeof ToolName>;
export type ToolCall = z.infer<typeof ToolCall>;
export type GuardrailEvent = z.infer<typeof GuardrailEvent>;
export type Term = z.infer<typeof Term>;
export type DictionaryEntry = z.infer<typeof DictionaryEntry>;
export type Review = z.infer<typeof Review>;
