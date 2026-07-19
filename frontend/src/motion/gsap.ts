// GSAP wiring — register the React hook ONCE, here, so bundlers never tree-shake it away.
//
// The GSAP React hook must be registered before any component calls useGSAP(); doing it in a
// single side-effecting module (imported via the motion/ barrel) is the ordering idiom used
// elsewhere in the app (see main.tsx:1's "must initialize before first render" comment).
// Re-exporting gsap + useGSAP from here gives the rest of the motion layer + the gallery a
// single import surface and guarantees the plugin registration side effect has run.
//
// GSAP is 100% free incl. all plugins since 2025-04-30 — no license key, no token-gated
// plugin is imported here, no telemetry in the core tween runtime (13-RESEARCH §State of the Art).
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export { gsap, useGSAP };
