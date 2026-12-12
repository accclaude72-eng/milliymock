import { describe, expect, it } from "vitest";
import { gradeAnswers, interpret } from "@/lib/omr/grade";
import { expandKey, normalizeSpec, PRESETS, sheetLayout, slotsOf, testMax, type TestSpec } from "@/lib/omr/layout";
import { decideAll, readSheet } from "@/lib/omr/reader";
import { raschFit } from "@/lib/rasch";

const simple: TestSpec = { secs: [{ ty: "C", n: 20, o: "ABCD", p: 1 }], nv: 2 };

/** Draws an answer sheet the way the printer would (5 px per mm) and fills some bubbles. */
function render(T: TestSpec, fill: Record<string, number>, k = 5) {
  const L = sheetLayout(T);
  if ("error" in L) throw new Error(L.error);
  const W = 210 * k;
  const H = 297 * k;
  const g = new Uint8Array(W * H).fill(250);
  const rect = (x: number, y: number, w: number, h: number, v: number) => {
    for (let yy = Math.round(y * k); yy < Math.round((y + h) * k); yy++) for (let xx = Math.round(x * k); xx < Math.round((x + w) * k); xx++) g[yy * W + xx] = v;
  };
  for (const [mx, my] of [[8, 8], [195, 8], [8, 282], [195, 282]]) rect(mx, my, 7, 7, 10);
  for (let x = 21; x < 70; x += 4) rect(x, 18, 2.6, 6, 20); // the centre's name, top-left
  for (const o of L.ops) {
    if (o[0] !== "b") continue;
    const [, bx, by, br, lab] = o;
    const key = Object.keys(L.bubbles).find((kk) => L.bubbles[kk][0] === Math.round(bx * 100) / 100 && L.bubbles[kk][1] === Math.round((297 - by) * 100) / 100 && L.bubbles[kk][2] === br)!;
    const filled = fill[key] ?? 0;
    for (let yy = Math.floor((by - br - 1) * k); yy <= (by + br + 1) * k; yy++)
      for (let xx = Math.floor((bx - br - 1) * k); xx <= (bx + br + 1) * k; xx++) {
        const d = Math.hypot(xx / k - bx, yy / k - by);
        if (filled && d <= br) g[yy * W + xx] = filled;
        else if (Math.abs(d - br) <= 0.2) g[yy * W + xx] = 40;
        else if (d < br * 0.35 && lab) g[yy * W + xx] = 150; // printed letter inside
      }
  }
  return { g, W, H, L };
}

describe("titul layout", () => {
  it("fits the national-certificate presets", () => {
    for (const p of Object.values(PRESETS)) expect("error" in sheetLayout({ secs: p.secs, nv: 2, lang: p.lang })).toBe(false);
  });
  it("counts slots, written tasks and max points", () => {
    const T: TestSpec = { secs: PRESETS.kimyo.secs, nv: 1 };
    const X = slotsOf(T);
    expect(X.slots.length).toBe(32 + 3 + 10);
    expect(X.wr.map((w) => w.m)).toEqual([25, 25, 25]);
    expect(testMax(T)).toBe(45 + 75);
  });
  it("rejects a test that does not fit", () => {
    expect("error" in sheetLayout({ secs: [{ ty: "C", n: 99, o: "ABCDEFGH" }, { ty: "C", n: 99, o: "ABCDEFGH" }], nv: 1 })).toBe(true);
  });
  it("expands and validates the key", () => {
    const T: TestSpec = { secs: [{ ty: "C", n: 3, o: "ABCD" }, { ty: "S", n: 1, k: 2 }, { ty: "F", n: 1, o: "TFN" }], nv: 1 };
    expect(expandKey(T, "a b c NG")).toEqual(["A", "B", "C", "Y", "Y", "N"]);
    expect(() => expandKey(T, "ABE N")).toThrow(/E/);
    expect(() => expandKey(T, "AB")).toThrow(/to‘liq/);
    expect(normalizeSpec({ secs: [{ ty: "C", n: 500, o: "XYZ" }], nv: 40 })).toEqual({ secs: [{ ty: "C", n: 99, o: "ABCD", p: 1 }], nv: 10, lang: "uz" });
  });
});

describe("grading", () => {
  const key = expandKey(simple, "ABCDABCDABCDABCDABCD");
  it("counts multiple marks as wrong and needs a verdict for doubtful answers", () => {
    const ans = key.slice();
    ans[0] = "*";
    ans[1] = "-";
    ans[2] = "D";
    const g = gradeAnswers(simple, key, ans, {});
    expect(g.correct).toBe(17);
    expect(g.items[0].ok).toBe(false);
    ans[3] = "?";
    expect(() => gradeAnswers(simple, key, ans, {})).toThrow(/shubhali/);
    const g2 = gradeAnswers(simple, key, ans, {}, { "3": true, "2": true });
    expect(g2.correct).toBe(18);
    expect(g2.items[2].manual).toBe(true);
  });
});

describe("OMR reader", () => {
  it("reads ID, variant and answers from a clean sheet", () => {
    const fill: Record<string, number> = { id0_1: 30, id1_0: 30, id2_4: 30, id3_3: 30, var_2: 30 };
    const marks = "ABCDDCBAABCDDCBAABCD";
    [...marks].forEach((L, i) => (fill[`q${i + 1}_${L}`] = 30));
    fill.q5_A = 30; // question 5: two marks
    delete fill.q7_B; // question 7: blank
    const { g, W, H, L } = render(simple, fill);
    const r = readSheet(g, W, H, L.bubbles);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = interpret(decideAll(r.D, r.weak), simple);
    expect(s.id).toBe("1043");
    expect(s.variant).toBe(2);
    expect(s.answers[0]).toBe("A");
    expect(s.answers[4]).toBe("*");
    expect(s.answers[6]).toBe("-");
    expect(s.answers.join("")).toBe("ABCD*C-AABCDDCBAABCD");
  });
  it("refuses a sheet without corner squares", () => {
    const { W, H, L } = render(simple, {});
    expect(readSheet(new Uint8Array(W * H).fill(250), W, H, L.bubbles).ok).toBe(false);
  });
});

describe("Rasch", () => {
  it("ranks students by raw score and finds the hardest item", () => {
    // 40 students × 10 items, deterministic pattern: item i is answered by students with ability > i.
    const items = Array.from({ length: 10 }, (_, i) => ({ id: `q${i + 1}`, m: 1 }));
    const persons = Array.from({ length: 40 }, (_, j) => ({ id: `s${j}`, x: items.map((_, i) => ((j * 7 + i * 3) % 11 < 10 - i ? 1 : 0) as number | null) }));
    const r = raschFit(items, persons);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const raw = (id: string) => persons.find((p) => p.id === id)!.x.reduce((a: number, b) => a + (b ?? 0), 0);
    const ids = Object.keys(r.persons);
    for (const a of ids) for (const b of ids) if (raw(a) > raw(b)) expect(r.persons[a].th).toBeGreaterThan(r.persons[b].th);
    const used = r.items.filter((i) => i.used);
    const hardest = used.reduce((a, b) => ((b.b ?? 0) > (a.b ?? 0) ? b : a));
    const lowestP = used.reduce((a, b) => ((b.p ?? 100) < (a.p ?? 100) ? b : a));
    expect(hardest.id).toBe(lowestP.id);
    expect(r.converged).toBe(true);
  });
  it("refuses too little data", () => {
    expect(raschFit([{ id: "a", m: 1 }], [{ id: "x", x: [1] }]).ok).toBe(false);
  });
});
