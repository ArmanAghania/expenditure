// Motion layer barrel — the single import surface for the almanac GSAP helpers (UITH-03).
// Importing from here also runs motion/gsap.ts's `gsap.registerPlugin(useGSAP)` side effect.
export { gsap, useGSAP } from "./gsap";
export { prefersReducedMotion } from "./reducedMotion";
export { settle } from "./settle";
export { draw, type DrawOptions } from "./draw";
export { stagger, type StaggerOptions } from "./stagger";
