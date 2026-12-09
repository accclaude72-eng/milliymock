import { scryptSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { levelOf } from "@/lib/certificate";
import { aPlusPath, loginBase, makePassword, mondayOf, summarizeResults, uniqueLogin, weekLabel, weeklySeries } from "@/lib/school";

vi.mock("server-only", () => ({}));

describe("teacher logins and passwords", () => {
  it("turns Uzbek names into latin logins", () => {
    expect(loginBase("Dilnoza", "O‘rinova")).toBe("dilnoza.orinova");
    expect(loginBase("Шоҳрух", "Мўминов")).toBe("shohrux.mominov");
    expect(loginBase("G'ayrat", "Sh")).toBe("gayrat.sh");
    expect(loginBase("A", "")).toMatch(/^[a-z0-9.]{3,32}$/);
  });
  it("picks the next free login", () => {
    expect(uniqueLogin("ali.valiyev", [])).toBe("ali.valiyev");
    expect(uniqueLogin("ali.valiyev", ["ali.valiyev", "ali.valiyev2"])).toBe("ali.valiyev3");
  });
  it("makes readable passwords without look-alike characters", () => {
    const p = makePassword(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    expect(p).toMatch(/^[a-zA-Z]{4}-[2-9]{4}-[a-zA-Z]{2}$/);
    expect(p).not.toMatch(/[01lIoO]/);
  });
});

describe("weeks", () => {
  it("finds the Monday of any day", () => {
    expect(mondayOf("2026-12-09")).toBe("2026-12-07"); // Wednesday
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });
  it("labels weeks in Uzbek", () => {
    expect(weekLabel("2026-12-07")).toBe("7–13 dekabr");
    expect(weekLabel("2026-12-28")).toBe("28 dekabr – 3 yanvar");
  });
});

describe("result summaries", () => {
  const r = [
    { weekStart: "2026-11-30", percent: 60 },
    { weekStart: "2026-11-30", percent: 80 },
    { weekStart: "2026-12-07", percent: 90 },
  ];
  it("averages per week, oldest first", () => {
    expect(weeklySeries(r).map((w) => [w.weekStart, w.percent])).toEqual([
      ["2026-11-30", 70],
      ["2026-12-07", 90],
    ]);
  });
  it("reports trend and change", () => {
    const s = summarizeResults(r);
    expect(s.last).toBe(90);
    expect(s.change).toBe(20);
    expect(s.trend).toBe("up");
    expect(s.tests).toBe(3);
    expect(summarizeResults([]).trend).toBe("none");
  });
});

describe("A+ certificate path", () => {
  it("adds an A+ level at 95 %", () => {
    expect(levelOf(95).code).toBe("A+");
    expect(levelOf(94.9).code).toBe("A");
  });
  it("counts the raw points still missing on the best mock", () => {
    const p = aPlusPath([{ subjectCode: "chem", title: "Kimyo 1", percent: 80, score: 48, max: 60, at: 1 }], []);
    expect(p.subjects[0].pointsToAPlus).toBe(9); // 95 % of 60 = 57, best is 48
    expect(p.subjects[0].stage).toBe("B");
    expect(p.earned).toBe(false);
    expect(p.steps.find((s) => s.id === "mocks")?.done).toBe(false);
  });
  it("is earned with a 95 %+ full mock", () => {
    const mocks = [1, 2, 3].map((i) => ({ subjectCode: "bio", title: `Bio ${i}`, percent: 90 + i * 2, score: 90 + i * 2, max: 100, at: i }));
    const p = aPlusPath(mocks, [{ weekStart: "2026-12-07", percent: 92 }]);
    expect(p.earned).toBe(true);
    expect(p.steps.every((s) => s.done)).toBe(true);
    expect(p.progress).toBe(1);
  });
});

describe("parent tokens", async () => {
  const { signParentToken, verifyParentToken } = await import("@/lib/server/school");
  const key = Buffer.alloc(32, 7);
  it("round-trips and expires after 30 days", () => {
    const now = Date.UTC(2026, 11, 9);
    const { token } = signParentToken("11111111-1111-1111-1111-111111111111", now, key);
    expect(token.startsWith("p1.")).toBe(true);
    expect(verifyParentToken(token, now + 1000, key)).toBe("11111111-1111-1111-1111-111111111111");
    expect(verifyParentToken(token, now + 31 * 86_400_000, key)).toBeNull();
  });
  it("rejects tampered tokens and other keys", () => {
    const { token } = signParentToken("11111111-1111-1111-1111-111111111111", Date.now(), key);
    const [v, payload, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ c: "22222222-2222-2222-2222-222222222222", exp: Date.now() + 1e9 })).toString("base64url");
    expect(verifyParentToken(`${v}.${forged}.${sig}`, Date.now(), key)).toBeNull();
    expect(verifyParentToken(`${v}.${payload}.${sig}`, Date.now(), Buffer.alloc(32, 8))).toBeNull();
    expect(verifyParentToken("eyJhbGciOi.x.y", Date.now(), key)).toBeNull();
  });
});

describe("lab secret code", async () => {
  const { verifyLabCode } = await import("@/lib/server/lab-access");
  const salt = Buffer.alloc(16, 3);
  const stored = `scrypt:${salt.toString("hex")}:${scryptSync("open-sesame", salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex")}`;
  it("accepts the code regardless of case and spaces", () => {
    expect(verifyLabCode("open-sesame", stored)).toBe(true);
    expect(verifyLabCode("  OPEN-Sesame ", stored)).toBe(true);
  });
  it("rejects wrong codes and a missing hash", () => {
    expect(verifyLabCode("open-sesam", stored)).toBe(false);
    expect(verifyLabCode("", stored)).toBe(false);
    expect(verifyLabCode("open-sesame", "")).toBe(false);
  });
});
