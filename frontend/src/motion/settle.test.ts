import { afterEach, describe, expect, it, vi } from "vitest";
import { settle } from "./settle";
import { prefersReducedMotion } from "./reducedMotion";

// The shared test/setup.ts matchMedia stub ALWAYS returns matches:false, so a reduce=TRUE
// case needs a per-test override (13-RESEARCH Wave-0 gap). vi.stubGlobal replaces
// window.matchMedia (window === globalThis under jsdom); unstubbed after each test so the
// call-time guard reads the fresh value every run.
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

describe("settle", () => {
  it("renders FINAL STATE and creates no tween when reduced motion is requested", () => {
    stubReducedMotion(true);
    const render = vi.fn();
    const result = settle(1_250_000, render);
    // Final figure rendered immediately; no count-up, no gsap tween returned.
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith(1_250_000);
    expect(result).toBeUndefined();
  });

  it("returns a 1.4s power2.out count-up tween when motion is allowed", () => {
    stubReducedMotion(false);
    const render = vi.fn();
    const tween = settle(1_250_000, render);
    expect(tween).toBeDefined();
    expect(tween!.duration()).toBe(1.4);
    expect(tween!.vars.ease).toBe("power2.out");
    tween!.kill();
  });

  it("uses NO overshoot easing on the data value (never blows past the true figure)", () => {
    stubReducedMotion(false);
    const tween = settle(100, vi.fn());
    expect(String(tween!.vars.ease)).not.toMatch(/back|elastic|bounce/i);
    tween!.kill();
  });

  it("lands the final onUpdate frame exactly on the true figure", () => {
    stubReducedMotion(false);
    const render = vi.fn();
    const tween = settle(500, render);
    tween!.progress(1); // jump to the end of the tween
    const lastValue = render.mock.calls.at(-1)?.[0];
    expect(lastValue).toBe(500);
    tween!.kill();
  });

  it("reads prefers-reduced-motion at CALL TIME, not module load", () => {
    stubReducedMotion(false);
    expect(prefersReducedMotion()).toBe(false);
    // Flip the OS/gallery preference and call again — the guard must reflect the new value.
    stubReducedMotion(true);
    expect(prefersReducedMotion()).toBe(true);
  });
});
