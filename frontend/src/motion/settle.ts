import { gsap } from "./gsap";
import { prefersReducedMotion } from "./reducedMotion";

// settle — the count-up "figure settling into place" helper. HERO FIGURE ONLY (once per
// screen, ~1.4s); NEVER count-up on every number (13-UI-SPEC §Motion Layer hard rules).
//
// Money contract (CLAUDE.md): settle animates a DISPLAY-ONLY numeric proxy `{ v }` and hands
// each frame's value to `render`. The caller keeps the TRUE figure as a formatMoney Decimal
// string and only re-typesets it — settle never Number()/parseFloat()s a money value, and the
// final frame lands EXACTLY on the target figure. Overshoot / rubber-band easing is BANNED on
// data values: a count-up must never blow past the true figure.
//
// Reduced motion → render(to) immediately (FINAL STATE, no count-up) and return undefined.
export function settle(
  to: number,
  render: (value: number) => void,
  from = 0,
): gsap.core.Tween | undefined {
  if (prefersReducedMotion()) {
    render(to); // FINAL STATE — the true figure, no animation
    return undefined;
  }
  const proxy = { v: from };
  return gsap.to(proxy, {
    v: to,
    duration: 1.4,
    ease: "power2.out", // ease-OUT settle; NO overshoot ease on data
    onUpdate: () => render(proxy.v),
  });
}
