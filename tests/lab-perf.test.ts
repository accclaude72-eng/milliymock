import { describe, expect, it } from "vitest";
import { dprRange } from "@/components/lab/auto-quality";
import { QUALITY } from "@/components/lab/lab-runtime";

describe("adaptive render resolution", () => {
  it("never renders above the screen's own pixel ratio", () => {
    // measured bug: on a 1.25× screen the medium preset was pushed to 1.43 → 60 → 30 fps
    expect(dprRange(QUALITY.medium, 1.25)[1]).toBe(1.25);
    expect(dprRange(QUALITY.ultra, 1)[1]).toBe(1);
    expect(dprRange(QUALITY.high, 3)[1]).toBe(2); // the preset stays the upper bound on dense screens
  });
  it("can always step down for weak GPUs, but not below 0.75", () => {
    for (const q of Object.values(QUALITY)) {
      const [min, max] = dprRange(q, 2);
      expect(min).toBeGreaterThanOrEqual(0.5);
      expect(min).toBeLessThanOrEqual(0.75);
      expect(max).toBeGreaterThanOrEqual(min);
    }
  });
});
