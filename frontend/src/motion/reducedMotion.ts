// prefers-reduced-motion guard — the hard motion contract of the whole v1.1 milestone.
//
// MUST be read at CALL TIME (a function, never a module-load snapshot) so that an OS
// preference change or the /dev/almanac gallery's reduced-motion toggle is honored the
// next time a helper runs (13-RESEARCH Pitfall 4). When this returns true, EVERY motion
// helper renders FINAL STATE immediately: no tween, no count-up, no draw — a reduced-motion
// user sees the SAME information, statically (13-UI-SPEC §Motion Layer, mandatory).
//
// Pure named-export module, mirroring lib/date/persianDigits.ts. The `typeof window` guard
// keeps it SSR/non-DOM safe (returns false when there is no window).
export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
