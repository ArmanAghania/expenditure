import { gsap } from "./gsap";
import { prefersReducedMotion } from "./reducedMotion";

export interface StaggerOptions {
  duration?: number;
  stagger?: number;
}

// stagger — a small ordered fade+rise reveal for ledger rows / mini-bars. Each row fades in
// from opacity 0 / y 8 in sequence (~0.03s apart), ease-out, no overshoot. Reduced motion →
// snap every target to its FINAL state (opacity 1, y 0) via gsap.set and return undefined, so
// the same rows are visible statically.
export function stagger(
  targets: gsap.TweenTarget,
  { duration = 0.4, stagger = 0.03 }: StaggerOptions = {},
): gsap.core.Tween | undefined {
  if (prefersReducedMotion()) {
    gsap.set(targets, { opacity: 1, y: 0 }); // FINAL STATE — all rows revealed
    return undefined;
  }
  return gsap.from(targets, {
    opacity: 0,
    y: 8,
    duration,
    stagger,
    ease: "power2.out",
  });
}
