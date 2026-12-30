import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/intake/csv";
import { parseDictionary, parseScript } from "@/lib/intake/script";
import { srtTime, toSrt } from "@/lib/intake/time";

const head = "line,start,end,speaker,text\n";

describe("script intake", () => {
  it.each([["amina", 24], ["tiny-seed", 39]])("reads %s", (name, count) => {
    const { lines, problems } = parseScript(readFileSync(`content/scripts/${name}.csv`, "utf8"));
    expect(problems).toEqual([]);
    expect(lines).toHaveLength(count);
  });
  it("names the line that overlaps, is too short, or ends early", () => {
    const { problems } = parseScript(`${head}1,0:01.0,0:03.0,,One.\n2,0:02.7,0:05.0,,Two.\n3,0:06.0,0:06.8,,Three.\n4,0:09.0,0:08.0,,Four.\n`);
    expect(problems.map((p) => p.message)).toEqual([
      "Line 3 has a 0.8 s slot. The shortest slot Tailpop voices is 1.0 s.",
      "Line 4 ends before it starts.",
      "Lines 1 and 2 overlap by 0.3 s.",
    ]);
  });
  it("refuses more than 400 lines", () => {
    const rows = Array.from({ length: 401 }, (_, i) => `${i + 1},${i * 2},${i * 2 + 1.5},,Hi.`).join("\n");
    expect(parseScript(head + rows).problems[0]?.line).toBe(401);
  });
  it("round-trips SRT", () => {
    const srt = toSrt([{ startMs: 1000, endMs: 3500, text: "Orúkọ rẹ̀ ni Wangari." }]);
    expect(parseScript(srt).lines[0]).toMatchObject({ line: 1, startMs: 1000, endMs: 3500, text: "Orúkọ rẹ̀ ni Wangari." });
    expect(srtTime(3_723_045)).toBe("01:02:03,045");
  });
  it("reads a dictionary and spreads a language-free entry to every language", () => {
    const { entries, problems } = parseDictionary("term,kind,language,written,spoken,note\nPOS,keep,,,,\nKano,name,yo,Kano,Kánò,\nx,bad,,,,\n");
    expect(entries).toHaveLength(4);
    expect(problems).toHaveLength(1);
  });
  it("quotes cells and disarms formulas", () => {
    const text = toCsv([["a,b", '=HYPERLINK("x")', 'say "hi"\nthere', 3]]);
    expect(parseCsv(text)).toEqual([["a,b", `'=HYPERLINK("x")`, 'say "hi"\nthere', "3"]]);
  });
});
