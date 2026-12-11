import { describe, expect, it } from "vitest";
import { gradeSheet, parseAiSheet, parseKey } from "@/lib/sheet-check";
import { normalizePhone, renderSms, smsParts } from "@/lib/sms";

describe("sms", () => {
  it("renders a template in plain GSM text", () => {
    const t = renderSms("Farzandingiz {ism} bugun ({sana}) {guruh} darsiga kelmadi. {yoq}", { ism: "Mohinur", sana: "11.12", guruh: "9-B kimyo" });
    expect(t).toBe("Farzandingiz Mohinur bugun (11.12) 9-B kimyo darsiga kelmadi.");
    expect(smsParts(renderSms("{m}", { m: "O‘zlashtirdi" }))).toMatchObject({ parts: 1, gsm: true });
  });
  it("counts parts", () => {
    expect(smsParts("a".repeat(161)).parts).toBe(2);
    expect(smsParts("ж".repeat(71)).parts).toBe(2);
  });
  it("normalizes Uzbek phone numbers", () => {
    expect(normalizePhone("90 123 45 67")).toBe("+998901234567");
    expect(normalizePhone("+998 (90) 123-45-67")).toBe("+998901234567");
    expect(normalizePhone("12345")).toBeNull();
  });
});

describe("AI sheet check", () => {
  it("parses keys in many formats", () => {
    expect(parseKey("1A 2c 3-B 4) d")).toEqual(["A", "C", "B", "D"]);
    expect(parseKey("acbd")).toEqual(["A", "C", "B", "D"]);
  });
  it("grades against the detected variant", () => {
    const keys = [["A", "B", "C"], ["C", "C", "A"]];
    const s = parseAiSheet('Natija: ```json {"variant": "2", "answers": ["c","b","a"]}```');
    expect(s).toEqual({ variant: 2, answers: ["C", "B", "A"] });
    const g = gradeSheet(keys, s!);
    expect(g).toMatchObject({ variant: 2, correct: 2, total: 3 });
  });
  it("asks for a clearer photo when the variant is unknown", () => {
    expect(gradeSheet([["A"], ["B"]], { variant: null, answers: ["A"] })).toHaveProperty("error");
    expect(gradeSheet([["A", "B"]], { variant: null, answers: ["A", "C"] })).toMatchObject({ variant: 1, correct: 1 });
  });
});
