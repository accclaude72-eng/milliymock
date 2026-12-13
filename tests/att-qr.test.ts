import { describe, expect, it } from "vitest";
import { WINDOW_MS, attCode, codeValid, parseQr, qrPayload, windowOf } from "@/lib/att-qr";

const S = "test-secret";
const G = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("QR attendance codes", () => {
  it("are 6 digits and stable for the same window", () => {
    const c = attCode(S, G, "2026-12-13", 100);
    expect(c).toMatch(/^\d{6}$/);
    expect(attCode(S, G, "2026-12-13", 100)).toBe(c);
  });

  it("differ by group, day, window and secret", () => {
    const c = attCode(S, G, "2026-12-13", 100);
    expect(attCode(S, G.replace("0f8", "1f8"), "2026-12-13", 100)).not.toBe(c);
    expect(attCode(S, G, "2026-12-14", 100)).not.toBe(c);
    expect(attCode(S, G, "2026-12-13", 101)).not.toBe(c);
    expect(attCode("other", G, "2026-12-13", 100)).not.toBe(c);
  });

  it("accept the current and two earlier windows only", () => {
    const now = 1_765_000_000_000;
    const w = windowOf(now);
    expect(codeValid(S, G, "d", attCode(S, G, "d", w), now)).toBe(true);
    expect(codeValid(S, G, "d", attCode(S, G, "d", w - 2), now)).toBe(true);
    expect(codeValid(S, G, "d", attCode(S, G, "d", w - 3), now)).toBe(false);
    expect(codeValid(S, G, "d", attCode(S, G, "d", w + 1), now)).toBe(false);
    expect(codeValid(S, G, "d", attCode(S, G, "d", w), now + 4 * WINDOW_MS)).toBe(false);
  });

  it("round-trips the QR payload and rejects junk", () => {
    const p = qrPayload(G, 123, "004567");
    expect(parseQr(p)).toEqual({ groupId: G, w: 123, code: "004567" });
    expect(parseQr("https://example.com")).toBeNull();
    expect(parseQr(`BEST-ATT|${G}|1|12345`)).toBeNull();
  });
});
