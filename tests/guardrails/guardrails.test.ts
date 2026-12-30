import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as g from "@/lib/guardrails";

const rule = (attempt: () => unknown) => {
  try {
    attempt();
  } catch (e) {
    if (e instanceof g.Blocked) return e.rule;
    throw e;
  }
  return null;
};
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

describe("guardrails", () => {
  it("G1 refuses changed English", () => {
    const hash = g.fingerprint("Amina paid 2,500 naira.");
    expect(rule(() => g.guardApproved(1, "Amina paid 2,500 naira.", hash))).toBeNull();
    expect(rule(() => g.guardApproved(1, "Amina paid 2,050 naira.", hash))).toBe("G1");
  });
  it("G2 refuses a take past the limit", () => expect(rule(() => g.guardTake(1, "yo", 5, 4))).toBe("G2"));
  it("G3 refuses a sixth run in an hour and a fourth at once", () => {
    expect(rule(() => g.guardVisitor(5, 0))).toBe("G3");
    expect(rule(() => g.guardVisitor(0, 3))).toBe("G3");
    expect(rule(() => g.guardVisitor(4, 2))).toBeNull();
  });
  it("G4 refuses a run without rights", () => {
    expect(rule(() => g.guardRights({ statement: "", confirmed: true }))).toBe("G4");
    expect(rule(() => g.guardRights({ statement: "CC BY 4.0", confirmed: false }))).toBe("G4");
  });
  it("G5 refuses a language that isn't offered", () => expect(rule(() => g.guardLanguage("ig"))).toBe("G5"));
  it("G6 refuses any voice off the ready-made list, and no source file names a cloning endpoint", () => {
    expect(rule(() => g.guardVoice("elevenlabs", "someone-else"))).toBe("G6");
    const source = ["app", "lib", "config"].flatMap(files).filter((f) => /\.tsx?$/.test(f));
    for (const f of source)
      expect([f, /voices\/add|voice-clon|\/clone|replicat(e|ion)[-_/]voice|create_voice/i.test(readFileSync(f, "utf8"))]).toEqual([f, false]);
  });
  it("G8 refuses chat residue", () => expect(rule(() => g.guardDraft(1, "fr", "ChatGPT said: Bonjour"))).toBe("G8"));
  it("G9 refuses a long visitor sentence", () => expect(rule(() => g.guardVisitorSentence("a".repeat(201)))).toBe("G9"));
  it("G10 exports only settled lines", () => {
    expect(["passed", "approved-by-person", "needs-person", "queued"].map(g.mayExport)).toEqual([true, true, false, false]);
  });
});
