import { describe, expect, it } from "vitest";
import enPredictions from "./locales/en/predictions.json";
import faPredictions from "./locales/fa/predictions.json";

// Phase-16 VALIDATION Wave-0 i18n gate (T-16-02): the predictions namespace gains
// exactly two new keys this phase — series.delta and total — in BOTH locales, and
// no other key may drift. This is a pure JSON parity check (no provider harness).

// Flatten a nested translation object to dotted leaf keys, for parity checks.
function leafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v !== null && typeof v === "object"
      ? leafKeys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe("predictions namespace i18n parity", () => {
  const en = enPredictions as Record<string, unknown>;
  const fa = faPredictions as Record<string, unknown>;

  it("has the two new keys present and non-empty in EN", () => {
    expect((en.series as Record<string, string>).delta).toBe("Delta");
    expect(en.total).toBe("Total");
  });

  it("has the two new keys present and non-empty in FA", () => {
    const faDelta = (fa.series as Record<string, string>).delta;
    const faTotal = fa.total as string;
    expect(faDelta).toBe("اختلاف");
    expect(faDelta.trim().length).toBeGreaterThan(0);
    expect(faTotal).toBe("جمع");
    expect(faTotal.trim().length).toBeGreaterThan(0);
    // FA must be a real translation, never the EN fallback.
    expect(faDelta).not.toBe("Delta");
    expect(faTotal).not.toBe("Total");
  });

  it("has identical key sets across en/fa (no key drifted)", () => {
    expect(leafKeys(en).sort()).toEqual(leafKeys(fa).sort());
  });
});
