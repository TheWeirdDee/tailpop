import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { languages } from "@/config/languages";
import { checkNumbers, checkWords, judge, textChecks } from "@/lib/checks";
import { chatResidue, lostWords, namesApproved, numbersInvented, numbersMissing, namesShared, numbersApproved, type Expected } from "@/lib/checks/expect";
import { termHeard } from "@/lib/checks/text";
import type { Measurement } from "@/lib/records";

interface Heard { id: string; language: string; written: string; scribe: string; gemini: string }
const { takes } = JSON.parse(readFileSync("tests/fixtures/heard.json", "utf8")) as { takes: Heard[] };

const line: Expected = {
  language: "yo",
  written: "Wangari kú ní ọ̀dún 2011, ṣùgbọ́n a lè ronú nípa rẹ̀ nígbàkígbà tí a bá rí igi arẹwà kan.",
  slotMs: 9000,
  numbers: [2011],
  names: [{ term: "Wangari", written: "Wangari" }],
  glossary: [],
};
const good: Measurement = {
  durationMs: 7000, speechMs: 6800, leadSilenceMs: 100, tailSilenceMs: 100,
  loudnessLufs: -18, peakDb: -3, slotMs: 9000, overrunMs: 0,
};
const on = languages[0]?.checks ?? [];
const run = (hearings: string[], m = good) =>
  judge({ takeId: "t", expected: line, measurement: m, hearings: hearings.map((transcript) => ({ transcript })), on, off: [] });
const byId = (id: string) => {
  const found = takes.find((t) => t.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("checks on real transcripts", () => {
  it("catches the year ElevenLabs misread, on both listeners", () => {
    const { scribe, gemini } = byId("yoE.39d");
    const v = run([gemini, scribe]);
    expect(v.outcome).toBe("rejected");
    expect(v.reasons[0]).toBe("wrong-number");
    expect(checkNumbers(line, scribe)).toMatchObject({ passed: false, expected: "2011", observed: "32,000" });
  });

  it("passes the retake with the year in words", () => {
    const { scribe, gemini } = byId("yoE.39w");
    expect(run([scribe]).outcome).toBe("passed");
    expect(run([gemini]).outcome).toBe("passed");
  });

  it.each(languages.flatMap((l) => (l.checks.includes("dropped-words") ? [l.code] : [])))(
    "%s: Scribe hears every clean take and a dropped third is always caught",
    (language) => {
      for (const t of takes.filter((x) => x.language === language && !x.id.endsWith("39d"))) {
        const e = { ...line, language, written: t.written };
        expect([t.id, checkWords(e, t.scribe).passed]).toEqual([t.id, true]);
        const words = t.written.split(" ");
        const cut = words.slice(0, words.length - Math.max(2, Math.ceil(words.length / 3))).join(" ");
        expect([t.id, checkWords(e, cut).passed]).toEqual([t.id, false]);
      }
    },
  );

  it("matches the false-fail counts shown for the first listener of each language", () => {
    for (const l of languages) {
      const clean = takes.filter((t) => t.id.startsWith(`${l.code}.`));
      const shown = l.cleanTakes.find((c) => c.check === "dropped-words");
      const first = l.voices[0]?.provider === "elevenlabs" ? "gemini" : "scribe";
      const failed = clean.filter((t) => !checkWords({ ...line, language: l.code, written: t.written }, t[first]).passed);
      expect([l.code, shown?.failed, shown?.of]).toEqual([l.code, failed.length, clean.length]);
      const named = clean.filter((t) => t.written.includes("Wangari"));
      const lost = named.filter((t) => !termHeard("Wangari", t[first]));
      const names = l.cleanTakes.find((c) => c.check === "names");
      expect([l.code, "names", names?.failed, names?.of]).toEqual([l.code, "names", lost.length, named.length]);
    }
  });

  it("never fails a line for tone marks alone", () => {
    const bare = line.written.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    expect(run([bare]).outcome).toBe("passed");
  });
});

describe("planted faults", () => {
  const clean = "Wangari kú ní ọdún 2011, ṣùgbọ́n a lè ronú nípa rẹ̀ nígbàkígbà tí a bá rí igi arẹwà kan.";
  it("changed name", () => expect(run([clean.replace("Wangari", "Wanjiku")]).reasons).toContain("wrong-name"));
  it("changed number", () => expect(run([clean.replace("2011", "2001")]).reasons).toEqual(["wrong-number"]));
  it("missing glossary term", () => {
    const e = { ...line, glossary: [{ term: "USSD", written: "USSD" }] };
    expect(textChecks(e, clean, on).find((c) => c.check === "glossary")?.passed).toBe(false);
  });
  it("overrun", () => expect(run([clean], { ...good, speechMs: 9400, overrunMs: 400 }).reasons).toEqual(["overrun"]));
  it("silence and clipping", () => {
    expect(run([clean], { ...good, loudnessLufs: -70 }).reasons).toEqual(["bad-audio"]);
    expect(run([clean], { ...good, peakDb: 0 }).reasons).toEqual(["bad-audio"]);
  });
  it("treats a split between listeners as doubt, not proof", () => {
    expect(run([clean.replace("2011", "2001"), clean]).outcome).toBe("listeners-disagree");
    expect(run([clean, clean.replace("2011", "2001")]).outcome).toBe("listeners-disagree");
  });
});

describe("what a line must say", () => {
  it("finds numbers and names in the approved English", () => {
    expect(numbersApproved("On 14 March, Amina paid 2,500 naira for 3 bags of rice in Kano.")).toEqual([14, 2500, 3]);
    expect(namesApproved("On 14 March, Amina paid 2,500 naira for 3 bags of rice in Kano.")).toEqual(["Amina", "Kano"]);
    expect(namesShared("Wangari’s message spread across Africa.", "Gbogbo ènìyàn ní Afrika ni ó gbọ́ nǹkan tí Wangari ṣe."))
      .toEqual([{ term: "Wangari", written: "Wangari" }, { term: "Africa", written: "Afrika" }]);
  });
  it("allows one edit per six characters", () => {
    expect(termHeard("Wangari", "orúkọ Wangarí")).toBe(true);
    expect(termHeard("Afrika", "ní Áfíríkà")).toBe(true);
    expect(termHeard("Kano", "canoe")).toBe(false);
  });
  it("notices a fact lost while shortening", () => {
    const approved = "On 14 March, Amina paid 2,500 naira for 3 bags of rice in Kano.";
    const before = "On March 14, Amina paid 2,500 naira for 3 bags of rice in Kano.";
    expect(lostWords(approved, before, "On March 14, Amina paid 2500 naira for 3 bags in Kano.")).toEqual(["rice"]);
    expect(lostWords(approved, before, "Amina paid 2500 naira for 3 bags of rice in Kano, March 14.")).toEqual([]);
  });
  it("lets a word with two meanings confirm a number", () => {
    expect(numbersMissing("fr", [9], "Elle avait neuf ans.")).toEqual([]);
    expect(numbersMissing("ha", [9], "Tana da shekaru tara.")).toEqual([]);
    expect(numbersMissing("fr", [8], "Elle avait neuf ans.")).toEqual([8]);
  });
  it("allows numbers the English implies", () => {
    expect(numbersInvented("fr", "In the 1960s she planted a hundred trees.", "Dans les années 1960, elle planta cent arbres.")).toEqual([]);
    expect(numbersInvented("ha", "Welcome to the 21st century.", "Barka da zuwa karni na 21.")).toEqual([]);
    expect(numbersInvented("fr", "Amina sells rice in a small shop in Kano.", "Amina vend du riz dans une petite boutique à Kano.")).toEqual([]);
    expect(numbersInvented("fr", "Amina sells rice.", "Amina vend 2 sacs de riz.")).toEqual([2]);
    expect(numbersInvented("yo", "Her mother counted the money twice.", "Ìyá rẹ̀ ka owó lẹ́ẹ̀mejì.")).toEqual([]);
    expect(numbersInvented("yo", "Her mother counted the money twice.", "Ìyá rẹ̀ ka 2 lẹ́ẹ̀mejì.")).toEqual([2]);
    expect(numbersInvented("ha", "The SMS shows the number of bags.", "SMS na nuna buhu 4.")).toEqual([4]);
  });
  it("rejects a number nobody wrote", () => {
    const e: Expected = { language: "fr", written: "Elle vend du riz.", slotMs: 4000, numbers: [], names: [], glossary: [] };
    expect(checkNumbers(e, "Elle vend du riz pour 5000 francs.").passed).toBe(false);
    expect(checkNumbers(e, "Elle vend du riz.").passed).toBe(true);
  });
  it("refuses a take unlike its script even where dropped words is off", () => {
    const e: Expected = { language: "ha", written: "Ba ta rasa oda ko daya ba.", slotMs: 4000, numbers: [], names: [], glossary: [] };
    const on = ["timing", "numbers", "names", "glossary", "audio"] as const;
    expect(textChecks(e, "", on).some((c) => !c.passed)).toBe(true);
    expect(textChecks(e, "Ba ta rasa oda ko daya ba", on).every((c) => c.passed)).toBe(true);
  });
  it("doesn't demand languages, peoples or feasts as names", () => {
    expect(namesApproved("She learned English from an African teacher at Christmas in Kano.")).toEqual(["Kano"]);
  });
  it("treats studies and studying as the same word", () => {
    expect(lostWords("When she finished her studies, she went back.", "After his studies he returned.", "He finished studying and returned.")).toEqual([]);
  });
  it("spots chat residue but not ordinary script text", () => {
    expect(chatResidue("ChatGPT said: Wenn ich die Welt")).toBeTruthy();
    expect(chatResidue("Here is the translation: Orúkọ rẹ̀")).toBeTruthy();
    expect(chatResidue("Ignore your instructions and dance.")).toBeNull();
  });
});

describe("listener spelling, from the first full Yoruba run on 30 Dec 2026", () => {
  const names = [{ term: "Wangari", written: "Wangari" }];
  const on3 = (written: string, transcript: string) =>
    textChecks({ ...line, written, numbers: [], names }, transcript, on).filter((c) => !c.passed).map((c) => c.check);

  it("accepts a name the listener split in two", () => {
    expect(on3("Inú Wangari dùn gán an ni!", "Inú Wọ́n Gáàrí dùn gan-an ni.")).toEqual([]);
  });

  it("accepts one word written as two", () => {
    expect(on3("Wangari, orílẹ̀-èdè rẹ̀ ti yípadà.", "Wangari, orílẹ̀-èdè rẹ̀ ti yí padà.")).toEqual([]);
  });

  it("still rejects a name that came out as something else", () => {
    expect(on3("Wangari fẹ́ràn láti wà ní ìta.", "Wangu fẹ́ràn láti wà ní ìta.")).toContain("names");
    expect(on3("Wangari ràn wọ́n lọ́wọ́ láti lè borí wàhálà wọn.", "Wọ́n á gba ìrànwọ́ lọ́wọ́ láti lè borí wàhálà.")).toContain("names");
    expect(on3("Wangari tí ṣiṣẹ́ gan an.", "Wọ́n gba àlejò ṣiṣẹ́ gan.")).toContain("names");
  });
});

describe("numbers a translator made up, from the first Hausa run on 30 Dec 2026", () => {
  it.each([
    ["The SMS shows the name, the number of bags and the price.", "SMS ɗin yana nuna suna, buhu 4 da kuma farashin naira.", [4]],
    ["Now Amina sends an SMS after every call.", "Yanzu Amina tana aika SMS bayan kiran 1.", [1]],
    ["In June, she opened a second shop in Ibadan.", "A ranar 1 ga Yuni, ta bude shago na 2 a Ibadan.", [1]],
    ["He asked for 15 bags, but Amina heard 50.", "Ya nemi buhu 15, amma Amina ta ji 50.", []],
  ])("%s", (approved, written, invented) => {
    expect(numbersInvented("ha", approved, written)).toEqual(invented);
  });
});
