import { describe, expect, it } from "vitest";
import { dayStreak, parseQuiz, quizPoints, slotOf, slotTopics } from "@/lib/chem-quiz";
import { isShortLogin, nameSlug, shortLogin, shortPassword, studentPassword } from "@/lib/school";

const bytes = (...xs: number[]) => Uint8Array.from(xs);

describe("short logins", () => {
  it("student and teacher logins never look alike", () => {
    const s = shortLogin("Dilnoza", "O‘rinova", "student", bytes(4, 8, 2));
    const t = shortLogin("Dilnoza", "O‘rinova", "teacher", bytes(4, 2, 9));
    expect(s).toBe("dilno48");
    expect(t).toBe("t.dilnozao42");
    expect(isShortLogin(s) && isShortLogin(t)).toBe(true);
    expect(s.startsWith("t.")).toBe(false);
  });
  it("handles cyrillic and very short names", () => {
    expect(nameSlug("Шоҳрух")).toBe("shohrux");
    expect(shortLogin("Al", "", "student", bytes(1, 2, 3))).toBe("al12");
    expect(shortLogin("A", "", "student", bytes(1, 2, 3))).toBe("a123");
    expect(shortLogin("Dilnoza", "", "student", bytes(4, 8, 2), true)).toBe("dilno482");
  });
  it("candidate ids and e-mails are not short logins", () => {
    expect(isShortLogin("mm-26-000123")).toBe(false);
    expect(isShortLogin("a@b.uz")).toBe(false);
  });
  it("student password is 6 digits", () => {
    expect(studentPassword(bytes(0, 11, 22, 33, 44, 55))).toBe("012345");
    expect(studentPassword(bytes(9, 9, 9, 9, 9, 9))).toMatch(/^\d{6}$/);
  });
  it("short password is 3 letters + 3 digits without confusing characters", () => {
    const p = shortPassword(bytes(0, 1, 2, 3, 4, 5));
    expect(p).toMatch(/^[a-z]{3}[2-9]{3}$/);
    expect(p).not.toMatch(/[01ilo]/);
  });
});

describe("hourly chemistry quiz", () => {
  it("slot is the start of the hour", () => {
    expect(slotOf(Date.parse("2026-12-11T10:42:13Z"))).toBe("2026-12-11T10:00:00.000Z");
  });
  it("topics rotate between hours", () => {
    expect(slotTopics("2026-12-11T10:00:00.000Z")).not.toEqual(slotTopics("2026-12-11T11:00:00.000Z"));
  });
  it("parses fenced JSON, letter answers and drops invalid items", () => {
    const good = (i: number, answer: unknown = 1) => ({ topic: i < 3 ? "organik" : "aralash", question: `Savol raqami ${i}?`, options: ["A) bir", "ikki", "uch", "to‘rt"], answer, explanation: "chunki" });
    const text = "```json\n" + JSON.stringify([good(0), good(1, "C"), { question: "yomon", options: ["x"] }, good(2), good(3), good(4), good(5)]) + "\n```";
    const q = parseQuiz(text);
    expect(q).toHaveLength(5);
    expect(q[0].options[0]).toBe("bir");
    expect(q[1].answer).toBe(2);
    expect(q[4].topic).toBe("aralash");
  });
  it("rejects garbage", () => {
    expect(parseQuiz("uzr, hozir tuza olmayman")).toEqual([]);
  });
  it("streak counts consecutive days ending today or yesterday", () => {
    expect(dayStreak(["2026-12-11", "2026-12-10", "2026-12-08"], "2026-12-11")).toBe(2);
    expect(dayStreak(["2026-12-10", "2026-12-09"], "2026-12-11")).toBe(2);
    expect(dayStreak(["2026-12-08"], "2026-12-11")).toBe(0);
  });
  it("points: 10 per correct, +10 for a perfect hour", () => {
    const five = Array.from({ length: 5 }, () => ({ slot: "a", correct: true }));
    expect(quizPoints([...five, { slot: "b", correct: true }, { slot: "b", correct: false }])).toBe(70);
  });
});
