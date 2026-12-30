import { z } from "zod";
import { policy } from "@/config/policy";

export const NumberStyle = z.enum(["as-written", "own-language", "english"]);
export type NumberStyle = z.infer<typeof NumberStyle>;

export const Rights = z.object({
  statement: z.string().trim().min(3).max(300),
  confirmed: z.literal(true),
  url: z.url({ protocol: /^https$/ }).nullable().default(null),
  fiction: z.boolean().default(false),
});
export type Rights = z.infer<typeof Rights>;

export const Settings = z.object({
  languages: z.array(z.string()).min(1),
  numbers: z.record(z.string(), NumberStyle).default({}),
  /** First voice per language, by position in config/languages.ts. */
  firstVoice: z.record(z.string(), z.number().int().nonnegative()).default({}),
  takeLimit: z.number().int().min(1).max(policy.takesPerLine.max),
  secondListener: z.enum(["on-problem", "always"]).default("on-problem"),
  reuseTakes: z.boolean().default(true),
  /** The version of the checks a run was judged with. */
  checks: z.number().int().default(1),
  /** Set when a visitor retakes a line of a saved run. */
  source: z.object({ runId: z.string(), language: z.string(), line: z.number().int() }).nullable().default(null),
});
export type Settings = z.infer<typeof Settings>;

export const Track = z.object({ lengthMs: z.number(), lufs: z.number(), truePeakDb: z.number(), lines: z.number() });
export const Rates = z.array(z.object({ model: z.string(), secondsPerChar: z.number(), takes: z.number() }));
export type Rates = z.infer<typeof Rates>;
