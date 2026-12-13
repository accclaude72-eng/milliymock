import { describe, expect, it } from "vitest";
import { type ExamQ, cleanHtml, makeVariants, renderPaper } from "@/lib/exam-paper";

const qs: ExamQ[] = Array.from({ length: 8 }, (_, i) => ({
  id: `q${i}`,
  type: "Y1",
  stem: `Savol ${i}`,
  options: ["A", "B", "C", "D"].map((l) => ({ letter: l, html: `${l}${i}` })),
  correct: "ABCD"[i % 4],
}));

describe("exam paper", () => {
  it("keeps variant 1 in the original order", () => {
    const [v1] = makeVariants(qs, 1, 42);
    expect(v1.items.map((x) => x.q.id)).toEqual(qs.map((q) => q.id));
    expect(v1.items.map((x) => x.correct)).toEqual(qs.map((q) => q.correct));
  });

  it("moves the key together with the shuffled options", () => {
    const vs = makeVariants(qs, 4, 7);
    for (const v of vs)
      for (const it of v.items) {
        const orig = it.q.options.find((o) => o.letter === it.q.correct)!.html;
        expect(it.options.find((o) => o.letter === it.correct)!.html).toBe(orig);
      }
  });

  it("is reproducible from the seed", () => {
    expect(makeVariants(qs, 3, 5)).toEqual(makeVariants(qs, 3, 5));
  });

  it("strips scripts and handlers from booklet HTML", () => {
    expect(cleanHtml('<b onclick="x()">H<sub>2</sub>O</b><script>alert(1)</script>')).toBe("<b>H<sub>2</sub>O</b>");
  });

  it("renders a paper per variant plus the key page", () => {
    const html = renderPaper({ centre: "BEST", title: "Test <1>", group: "9-B", teacher: "D K", date: "2026-12-13" }, makeVariants(qs, 2, 1));
    expect(html.match(/class="paper"/g)?.length).toBe(2);
    expect(html).toContain("Javoblar kaliti");
    expect(html).toContain("Test &lt;1&gt;");
    expect(renderPaper({ centre: "B", title: "t", group: "g", teacher: "t", date: "d" }, makeVariants(qs, 1, 1), false)).not.toContain("Javoblar kaliti");
  });
});
