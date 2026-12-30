import { describe, expect, it } from "vitest";
import { fold, shorten } from "@/lib/checks/text";
import { comparable, inWords, numbersIn, sayNumber } from "@/lib/checks/numbers";

const comparableWords = (n: number) => fold(sayNumber("yo", n)).map(shorten).join(" ");

describe("numbers", () => {
  it("reads Yoruba amounts the listeners wrote in testing", () => {
    expect(numbersIn("yo", "Amina san ẹgbẹ̀rún méjì àti ẹ̀ẹ́dẹ́gbẹ̀ta náírà fún àpò ìrẹsì mẹ́ta")).toEqual([2500, 3]);
    expect(numbersIn("yo", "ẹgbẹrun meji ati aadọta naira")).toEqual([2050]);
    expect(numbersIn("yo", "Wangari kú ní ọdún ẹgbẹ̀rún méjì àti mọ́kànlá")).toEqual([2011]);
    expect(numbersIn("yo", "Wangari kú ní ọdún ẹgbẹ̀rún méjìlélọ́gbọ̀n, ṣùgbọ́n")).toEqual([32000]);
    expect(numbersIn("yo", "náírà ẹgbẹ̀rún méjìdínlógún")).toEqual([18000]);
    expect(numbersIn("yo", "Àpò ìrẹsì kan náírà ẹgbẹ̀rún méjìdínláàdọ́ta àti ẹ̀ẹ́dẹ́gbẹ̀ta.")).toEqual([48500]);
    expect(numbersIn("yo", "Ní ọjọ́ kẹrìnlá oṣù kẹta")).toEqual([14, 3]);
  });

  it("reads Hausa, French and English words and digits", () => {
    expect(numbersIn("ha", "a shekara ta dubu biyu da sha daya, amma")).toEqual([2011]);
    expect(numbersIn("ha", "naira dubu biyu da ɗari biyar")).toEqual([2500]);
    expect(numbersIn("fr", "deux mille onze")).toEqual([2011]);
    expect(numbersIn("fr", "Quand elle eut sept ans, 2 500 nairas")).toEqual([7, 2500]);
    expect(numbersIn("en", "On 14 March, Amina paid 2,500 naira for three bags")).toEqual([14, 2500, 3]);
    expect(numbersIn("en", "one time she was the first")).toEqual([]);
  });

  it("round-trips every number it can say", () => {
    for (const language of ["yo", "ha", "fr", "en"])
      for (const n of [2, 14, 15, 19, 23, 25, 36, 48, 71, 80, 97, 100, 250, 999, 1000, 2011, 2050, 2500, 9000, 48500, 72000])
        expect([language, n, numbersIn(language, sayNumber(language, n))]).toEqual([language, n, [n]]);
  });

  it("writes digits as words, with the Yoruba ordinal for a date", () => {
    expect(inWords("yo", "Ní ọjọ́ 14, náírà 2,500")).toBe("Ní ọjọ́ kẹrìnlá, náírà ẹgbẹ̀rún méjì àti ẹ̀ẹ́dẹ́gbẹ̀ta".normalize("NFC"));
    expect(inWords("yo", "ní ọdún 2011")).toBe("ní ọdún ẹgbẹ̀rún méjì àti mọ́kànlá".normalize("NFC"));
  });

  it("compares a spoken number and its digits as the same word", () => {
    expect(comparable("ha", "a shekara ta dubu biyu da sha daya")).toEqual(comparable("ha", "a shekara ta 2011"));
  });
});

describe("Yoruba words for numbers", () => {
  it("gives every number from 1 to 999 its own spelling once long vowels are shortened", () => {
    const seen = new Set<string>();
    for (let n = 1; n < 1000; n++) seen.add(comparableWords(n));
    expect(seen.size).toBe(999);
  });
});
