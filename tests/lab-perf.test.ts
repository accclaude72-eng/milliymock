import { describe, expect, it } from "vitest";
import { dprRange, TOUCH_DPR_CAP } from "@/components/lab/auto-quality";
import { QUALITY, ZOOM_STEP, zoomedDistance } from "@/components/lab/lab-runtime";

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

describe("phones and tablets", () => {
  it("caps the render resolution on touch screens (3× phones shade 1.5× pixels)", () => {
    expect(dprRange(QUALITY.ultra, 3, true)[1]).toBe(TOUCH_DPR_CAP);
    expect(dprRange(QUALITY.high, 2.75, true)[1]).toBe(TOUCH_DPR_CAP);
    expect(dprRange(QUALITY.low, 3, true)[1]).toBe(1); // the preset can still be lower
    expect(dprRange(QUALITY.high, 2.75, false)[1]).toBe(2); // desktop unchanged
    for (const q of Object.values(QUALITY)) {
      const [min, max] = dprRange(q, 3, true);
      expect(min).toBeLessThanOrEqual(max);
    }
  });
  it("zoom buttons step the camera distance and respect the controls' limits", () => {
    expect(zoomedDistance(2.6, 1)).toBeCloseTo(2.6 / ZOOM_STEP);
    expect(zoomedDistance(2.6, -1)).toBeCloseTo(2.6 * ZOOM_STEP);
    expect(zoomedDistance(0.25, 1, 0.2, 5)).toBe(0.2);
    expect(zoomedDistance(4.5, -1, 0.2, 5)).toBe(5);
    // in then out returns to the start
    expect(zoomedDistance(zoomedDistance(3, 1), -1)).toBeCloseTo(3);
  });
});
