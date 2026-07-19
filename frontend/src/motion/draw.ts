import { gsap } from "./gsap";
import { prefersReducedMotion } from "./reducedMotion";

export interface DrawOptions {
  // Logical direction supplied by the caller (theme.direction) — the sweep ORIGIN follows it
  // so the gold underline/hairline draws from the logical START and mirrors under RTL. The
  // helper hardcodes no left/right; the caller passes its direction (13-UI-SPEC §RTL rules).
  direction?: "ltr" | "rtl";
  duration?: number;
  stagger?: number;
}

// draw — path/underline/hairline "draw-in" sweep (gold section underline, hairline rules).
// Animates scaleX 0 → 1 from the logical-start transform origin, with a small ordered stagger
// (~0.03s). No overshoot on data. Reduced motion → snap targets to their FINAL drawn state
// (scaleX 1) via gsap.set and return undefined.
export function draw(
  targets: gsap.TweenTarget,
  { direction = "ltr", duration = 0.6, stagger = 0.03 }: DrawOptions = {},
): gsap.core.Tween | undefined {
  const transformOrigin = direction === "rtl" ? "right center" : "left center";
  if (prefersReducedMotion()) {
    gsap.set(targets, { scaleX: 1, transformOrigin }); // FINAL STATE — fully drawn
    return undefined;
  }
  return gsap.from(targets, {
    scaleX: 0,
    transformOrigin,
    duration,
    stagger,
    ease: "power2.out",
  });
}
