import { createHash } from "node:crypto";
import { languageByCode, notOffered } from "@/config/languages";
import { policy } from "@/config/policy";
import { chatResidue } from "@/lib/checks/expect";
import type { GuardrailId } from "@/lib/records";
import { listenersFor } from "@/lib/router/routes";

export const guardrails: Record<GuardrailId, string> = {
  G1: "Blocks any change to the approved English after upload. Its fingerprint is checked before every step.",
  G2: "Blocks a take beyond the line's limit, and any step beyond a run's or a day's spend limit.",
  G3: "Blocks a full run without a workspace key, and visitor runs beyond 5 an hour each or 3 at once for everyone.",
  G4: "Blocks a run without a rights statement.",
  G5: "Blocks a language that isn't on the tested list. Each one has two listeners from two providers.",
  G6: "Blocks voice cloning. Only each provider's ready-made voices can be used.",
  G7: "Blocks a model reply that doesn't match its record twice in a row.",
  G8: "Blocks chat phrases in a draft before they can be voiced. Script text is never treated as an instruction.",
  G9: "Blocks scripts with overlapping lines, slots under 1.0 s or more than 400 lines, and visitor sentences over 200 characters.",
  G10: "Blocks a line that hasn't passed from the exported track. Its slot stays silent.",
};

export class Blocked extends Error {
  constructor(
    readonly rule: GuardrailId,
    reason: string,
    readonly line: number | null = null,
    readonly language: string | null = null,
  ) {
    super(reason);
    this.name = "Blocked";
  }
}

export const fingerprint = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export function guardApproved(line: number, approved: string, hash: string) {
  if (fingerprint(approved) !== hash)
    throw new Blocked("G1", "The approved English no longer matches the uploaded script.", line);
}

export function guardTake(line: number, language: string, take: number, limit: number) {
  if (take > limit)
    throw new Blocked("G2", `Take ${take} is beyond the limit of ${limit}.`, line, language);
}

export function guardRights(rights: { statement: string; confirmed: boolean }) {
  if (!rights.confirmed || rights.statement.trim().length < 3)
    throw new Blocked("G4", "No rights statement. Tailpop only voices scripts you have the right to use.");
}

export function guardLanguage(code: string) {
  const language = languageByCode(code);
  if (!language) {
    const known = notOffered.find((l) => l.code === code);
    throw new Blocked("G5", known ? `${known.name} is not offered. ${known.reason}` : "Unknown language.", null, code);
  }
  for (const voice of language.voices) listenersFor(voice.provider);
  return language;
}

const readyMade: Record<string, readonly string[]> = {
  elevenlabs: ["JBFqnCBsd6RMkjVDRZzb"],
  spitch: ["funmi", "amina"],
};

export function guardVoice(provider: string, voiceId: string) {
  if (!readyMade[provider]?.includes(voiceId))
    throw new Blocked("G6", `${voiceId} is not one of the ready-made voices Tailpop uses.`);
}

export function guardDraft(line: number, language: string, text: string) {
  const found = chatResidue(text);
  if (found) throw new Blocked("G8", `Chat phrase in the draft: "${found}".`, line, language);
}

export function guardVisitorSentence(text: string) {
  if (text.length > policy.script.visitorChars)
    throw new Blocked("G9", `The sentence has ${text.length} characters. The limit is ${policy.script.visitorChars}.`, 1);
}

export function guardVisitor(takesThisHour: number, running: number) {
  if (takesThisHour >= policy.visitor.takesPerHour)
    throw new Blocked("G3", `Visitor limit of ${policy.visitor.takesPerHour} live runs an hour reached.`);
  if (running >= policy.visitor.running)
    throw new Blocked("G3", `${policy.visitor.running} live runs are already going.`);
}

export const mayExport = (state: string) => state === "passed" || state === "approved-by-person";
