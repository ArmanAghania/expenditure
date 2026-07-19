import { afterEach, describe, expect, it, vi } from "vitest";
import { draw } from "./draw";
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

describe("draw", () => {
  it("snaps targets to the FINAL drawn state and creates no tween under reduced motion", () => {
    stubReducedMotion(true);
    const setSpy = vi.spyOn(gsap, "set");
    const el = document.createElement("div");
    const result = draw([el]);
    expect(result).toBeUndefined();
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(setSpy.mock.calls[0][1]).toMatchObject({ scaleX: 1 });
    setSpy.mockRestore();
  });

  it("returns a draw-in tween with an ordered stagger when motion is allowed", () => {
    stubReducedMotion(false);
    const el = document.createElement("div");
    const tween = draw([el]);
    expect(tween).toBeDefined();
    expect(tween!.vars.scaleX).toBe(0);
    expect(tween!.vars.stagger).toBe(0.03);
    expect(tween!.vars.ease).toBe("power2.out");
    tween!.kill();
  });

  it("mirrors the sweep origin under RTL (logical-start, no hardcoded left/right)", () => {
    stubReducedMotion(false);
    const ltr = draw([document.createElement("div")], { direction: "ltr" });
    const rtl = draw([document.createElement("div")], { direction: "rtl" });
    expect(ltr!.vars.transformOrigin).toBe("left center");
    expect(rtl!.vars.transformOrigin).toBe("right center");
    ltr!.kill();
    rtl!.kill();
  });
});
