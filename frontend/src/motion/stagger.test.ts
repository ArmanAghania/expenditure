import { afterEach, describe, expect, it, vi } from "vitest";
import { stagger } from "./stagger";
import { gsap } from "./gsap";

// Per-test matchMedia override — the shared setup.ts stub only covers reduce=false.
function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe("stagger", () => {
  it("snaps every row to its FINAL revealed state and creates no tween under reduced motion", () => {
    stubReducedMotion(true);
    const setSpy = vi.spyOn(gsap, "set");
    const rows = [document.createElement("li"), document.createElement("li")];
    const result = stagger(rows);
    expect(result).toBeUndefined();
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(setSpy.mock.calls[0][1]).toMatchObject({ opacity: 1, y: 0 });
    setSpy.mockRestore();
  });

  it("returns an ordered fade+rise reveal tween when motion is allowed", () => {
    stubReducedMotion(false);
    const rows = [document.createElement("li"), document.createElement("li")];
    const tween = stagger(rows);
    expect(tween).toBeDefined();
    expect(tween!.vars.opacity).toBe(0);
    expect(tween!.vars.y).toBe(8);
    expect(tween!.vars.stagger).toBe(0.03);
    expect(tween!.vars.ease).toBe("power2.out");
    tween!.kill();
  });
});
