---
phase: 13-design-system-foundation
verified: 2026-07-19T18:05:00Z
status: human_needed
score: 17/17 automated must-haves verified (2 human-verification items pending)
overrides_applied: 0
re_verification:
  # none — initial verification
human_verification:
  - test: "OPS-01 live Telegram token rotation"
    expected: "@BotFather /revoke → old token returns {\"ok\":false,\"error_code\":401}; new token returns {\"ok\":true}; new value set in every deployment env store (NOT git); Celery worker AND beat restarted; an existing linked telegram_chat_id still receives a message; no api.telegram.org/bot line in fresh worker logs"
    why_human: "Requires @BotFather owner access, deployment-env write, and process restart — no CLI/API available to the agent. Code seal is complete and independently committed (single interpolation site, httpx/httpcore WARNING pin, value-less .env.example, 81 notifications tests green); only the live rotation is operator-pending."
  - test: "13-04 /dev/almanac visual pass"
    expected: "Open http://localhost:<devport>/dev/almanac — palette swatches match locked hexes with flat leaf-hairline surfaces (not shadows); Playfair headings + JetBrains Mono figures with ligatures OFF (1 -> 2, != render as separate glyphs); FA/RTL toggle mirrors the whole gallery and Persian figures render TABULAR + column-aligned like EN; settle counts up ~1.4s smoothly without overshooting the true figure, stagger/draw play; reduced-motion toggle snaps every helper to FINAL STATE with the same information visible statically"
    why_human: "jsdom cannot render fonts or perceive motion — real-browser RTL mirroring, reduced-motion final-state, and Persian-digit tabular alignment need a human visual pass (13-VALIDATION §Manual-Only Verifications)."
---

# Phase 13: Design-system Foundation — Verification Report

**Phase Goal:** almanac MUI theme + self-hosted fonts + GSAP motion layer applied app-wide (UITH-01/02/03), plus OPS-01 (rotate the leaked Telegram token). FOUNDATION phase — NO screen behavior changes; verification surface is a dev-only `/dev/almanac` gallery.
**Verified:** 2026-07-19T18:05:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Almanac theme applies app-wide via existing LocaleProvider `<ThemeProvider>`, LTR + RTL, no second provider | ✓ VERIFIED | `LocaleProvider.tsx:27` `useMemo(() => createAppTheme(direction), [direction])` → single `<ThemeProvider theme={theme}>` (`:52`); `direction` derived from locale; emotionCache RTL engine untouched |
| 2 | createAppTheme('ltr') exposes gold.main #E3C06A, leaf.main rgba(227,192,106,.22), bg.default #0C1330, bg.paper #111A3D, error.main #D06D63, text.primary #F2ECD8, mode dark, + 5 custom variants | ✓ VERIFIED | `theme.test.ts` 8/8 pass; tokens.ts holds verbatim hexes; index.ts palette maps them; `primary.main = turq` (gold never primary) |
| 3 | Figure stack `"JetBrains Mono","Vazirmatn Variable",monospace` + tabular-nums + ligatures OFF (`"liga" 0`) — Persian digits fall to Vazirmatn | ✓ VERIFIED | index.ts:25/26/68-69 + `.figure` CssBaseline rule; theme.test asserts stack + `"liga" 0`; grep count 1 each |
| 4 | Every theme override is direction-agnostic — no hardcoded left/right/row-reverse | ✓ VERIFIED | `grep -Eic '\b(left|right|row-reverse)\b\s*:' index.ts` → 0; uses `border` (all-sides) + theme.direction; theme.test RTL regex assert passes |
| 5 | Custom gold/turq/grow/leaf + custom variants typecheck via MUI v9 augmentation, no `as any` | ✓ VERIFIED | augmentation.d.ts declares `@mui/material/styles` + `@mui/material/Typography`; the 2 `as any` grep hits are both inside COMMENTS, not casts; `npm run build` (= tsc && vite) exits 0 |
| 6 | No screen behavior change — screens re-typeset under new tokens, nothing recomputed | ✓ VERIFIED | build exit 0; full suite 551/551 (per env note); `#1565C0` grep → 0 (v1.0 blue superseded); money/persianDigits pipeline untouched |
| 7 | Three almanac faces self-hosted, `@font-face` injected at load, no CDN | ✓ VERIFIED | main.tsx lines 2-6 side-effect imports; 19 `.woff2` bundled in `dist/assets`; 0 CDN font URLs in src |
| 8 | Vazirmatn import gap closed (installed but never imported → now imported) | ✓ VERIFIED | main.tsx:2 `import "@fontsource-variable/vazirmatn"`; fonts.test.ts asserts it via `?raw` source read; 5/5 pass |
| 9 | Fonts are the only packaging deviation (D-05/D-06); gsap + @gsap/react remain the only new RUNTIME deps | ✓ VERIFIED | package.json dependencies block: only new runtime entries are `gsap@3.15.0`, `@gsap/react@2.1.2`, `@fontsource/*@5.3.0` (deviation documented in 13-02-SUMMARY / D-06) |
| 10 | src/motion/ exists with useGSAP scope + mandatory call-time reduced-motion guard + settle/draw/stagger | ✓ VERIFIED | motion/{reducedMotion,gsap,settle,draw,stagger,index}.ts present; gsap.ts registers useGSAP once; helpers call `prefersReducedMotion()` at call time |
| 11 | Reduced-motion → every helper renders FINAL STATE, no tween/count-up/draw | ✓ VERIFIED | settle→`render(to);return undefined`; draw/stagger→`gsap.set(final)`; motion tests (reduce=true via per-test `vi.stubGlobal`) pass, 10 tests green |
| 12 | settle count-up is hero figure only, ~1.4s power2.out, overshoot BANNED on data | ✓ VERIFIED | settle.ts `duration:1.4, ease:"power2.out"`; `grep back./elastic` → 0; settle.test asserts `duration()===1.4` |
| 13 | Reduced-motion guard read at CALL TIME (function), OS/gallery toggle honored | ✓ VERIFIED | reducedMotion.ts exports a function reading matchMedia inline; settle.test re-mocks between calls and gets new value |
| 14 | DEV-only /dev/almanac gallery demonstrates palette, faces, type scale, leaf hairline, each helper + reduced-motion path; tree-shaken from prod | ✓ VERIFIED (automated substance) | AlmanacGallery.tsx (269 lines) renders all specimens + reduced-motion Switch; Router.tsx DEV-guarded `lazy()`; build exit 0; `grep AlmanacGallery / dev/almanac` in dist → nothing. Visual perception → human item #2 |
| 15 | gsap + @gsap/react are the only new runtime deps, pinned exact | ✓ VERIFIED | `"gsap": "3.15.0"`, `"@gsap/react": "2.1.2"` exact pins in package.json |
| 16 | OPS-01 code seal present: single interpolation site, httpx/httpcore WARNING pin, value-less .env.example | ✓ VERIFIED | telegram.py:43 sole `bot{token}` site; 0 logger/print of URLs; base.py httpx+httpcore WARNING (1 each) + empty-default env read; .env.example:32 `# TELEGRAM_BOT_TOKEN=`; 81 notifications tests pass |
| 17 | OPS-01: new token never committed to git (git side of "deployment env only") | ✓ VERIFIED | `.env.example` value-less/commented; no token literal in tracked files; single construction seam `telegram_client()` reads `settings.TELEGRAM_BOT_TOKEN` |
| H1 | OPS-01 old token revoked (401) + new token live + existing linked chat still receives | ? NEEDS HUMAN | Live rotation — operator-only (see human_verification) |
| H2 | /dev/almanac real-browser visual: RTL mirroring, reduced-motion final-state, Persian tabular alignment, ligatures-off glyphs | ? NEEDS HUMAN | jsdom cannot render fonts/motion (see human_verification) |

**Score:** 17/17 automated must-haves verified; 2 known human-verification items pending.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/theme/tokens.ts` | Verbatim almanac hexes | ✓ VERIFIED | ink #0C1330, gold #E3C06A, leaf rgba(227,192,106,.22) etc.; pure module |
| `frontend/src/theme/augmentation.d.ts` | MUI v9 palette + variant augmentation | ✓ VERIFIED | declares styles + Typography modules; gold/turq/grow/leaf + 3 variants |
| `frontend/src/theme/index.ts` | Extended createAppTheme | ✓ VERIFIED | palette/typography/shape/components; mode dark; leaf hairline; no #1565C0 |
| `frontend/src/main.tsx` | 5 @fontsource side-effect imports | ✓ VERIFIED | Vazirmatn + Playfair 400/600 + JetBrains 400/600 |
| `frontend/src/motion/*` | reducedMotion, gsap, settle, draw, stagger, index | ✓ VERIFIED | all present + wired; barrel re-exports |
| `frontend/src/dev/almanac/AlmanacGallery.tsx` | DEV specimen sheet (≥60 lines) | ✓ VERIFIED | 269 lines; swatches, type ramp, hairline, all 3 helpers, reduced-motion toggle |
| `frontend/src/app/Router.tsx` | DEV-guarded lazy route | ✓ VERIFIED | `import.meta.env.DEV ? lazy(...)` + guarded `/dev/almanac` Route |
| `backend/config/settings/base.py` | env read + httpx/httpcore WARNING pin | ✓ VERIFIED | empty-default read + WARNING loggers |
| `backend/apps/notifications/telegram.py` | single interpolation site | ✓ VERIFIED | line 43 only; logging-free module |
| `.env.example` | value-less token line | ✓ VERIFIED | line 32 commented |
| Test files (fonts/theme/motion) | Wave-0 assertions | ✓ VERIFIED | 23/23 targeted tests pass |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| createAppTheme(direction) | LocaleProvider `<ThemeProvider>` | useMemo | ✓ WIRED | LocaleProvider.tsx:27,52 |
| main.tsx | @fontsource @font-face | side-effect import | ✓ WIRED | 19 woff2 bundled to app origin |
| settle/draw/stagger | reducedMotion.ts | `prefersReducedMotion()` at call time | ✓ WIRED | each helper guards; tests confirm re-read |
| Router.tsx | AlmanacGallery.tsx | `import.meta.env.DEV && lazy()` | ✓ WIRED | guarded route; tree-shaken in dist |
| settings.TELEGRAM_BOT_TOKEN | telegram_client() | single seam | ✓ WIRED | telegram.py:83 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| AlmanacGallery swatches | `theme.palette.*` | live `useTheme()` off createAppTheme | Yes — resolved theme tokens | ✓ FLOWING |
| AlmanacGallery figures | formatMoney/toPersianDigits | real money/locale pipeline (untouched) | Yes | ✓ FLOWING |
| settle hero | display-only numeric proxy; true value = formatMoney Decimal string | motion helper | Yes (proxy animated, Decimal string preserved per money contract) | ✓ FLOWING |

Note: motion helpers are consumed only by the gallery — this is BY DESIGN (helpers-only this phase; screen sequences begin Phase 15). Not an orphan.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Theme + font + motion tests | `npm test -- theme/ motion/` | 5 files, 23 tests passed | ✓ PASS |
| Production build | `npm run build` | built in 3.38s, exit 0 | ✓ PASS |
| Gallery tree-shaken from prod | `grep -R AlmanacGallery / dev/almanac dist` | no matches | ✓ PASS |
| Fonts self-hosted, no CDN | woff2 in dist / CDN url grep | 19 woff2, 0 CDN refs | ✓ PASS |
| OPS-01 notifications suite | `pytest apps/notifications/ -q` | 81 passed | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| UITH-01 | 13-03 | Almanac MUI theme app-wide, LTR/RTL | ✓ SATISFIED | Truths 1-6; theme.test 8/8; build green |
| UITH-02 | 13-02, 13-03 | Self-hosted serif+mono+Vazirmatn faces, no CDN | ✓ SATISFIED | Truths 3,7,8,9; 19 woff2, 0 CDN |
| UITH-03 | 13-04 | GSAP motion layer + reduced-motion guard + settle/draw/stagger, honored globally | ✓ SATISFIED | Truths 10-15; motion tests green (visual → H2) |
| OPS-01 | 13-01 | Rotate leaked Telegram token | ⧗ CODE SEAL SATISFIED / live rotation → H1 | Truths 16,17; 81 tests; live rotation operator-pending |

No orphaned requirements — all four phase-13 IDs are claimed by plans and accounted for.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| theme/index.ts | 42 | `as any` in text | ℹ️ Info | Inside a comment ("no `as any`") — not a cast; no impact |
| theme/augmentation.d.ts | 7 | `as any` in text | ℹ️ Info | Inside rationale comment — not a cast; no impact |
| dist/assets/index.js | — | 1.38 MB chunk > 500 kB | ℹ️ Info | Vite size warning only; pre-existing app-wide, not introduced by this phase |

No blocker or warning anti-patterns. No stubs, no empty handlers, no placeholder returns.

### Decision Coverage (D-01..D-08)

| Decision | Honored | Evidence |
|----------|---------|----------|
| D-01 Playfair Display serif | ✓ | serifFamily stack; playfair-display@5.3.0 |
| D-02 JetBrains Mono, ligatures off | ✓ | figureFamily + `"liga" 0, "calt" 0` |
| D-03 Persian digits → Vazirmatn tabular | ✓ | fallback stack order; pipeline untouched |
| D-04 keep Latin body stack, no new body face | ✓ | bodyFamily unchanged |
| D-05 @fontsource packaging | ✓ | @fontsource/* deps |
| D-06 documented deviation, gsap+@gsap/react only runtime | ✓ | deps block; 13-02-SUMMARY records deviation |
| D-07 DEV-only tree-shaken gallery | ✓ | Router DEV guard; dist grep empty |
| D-08 OPS-01 discrete do-early backend plan | ✓ | 13-01 backend-only; code seal + 81 tests |

### Human Verification Required

**1. OPS-01 live Telegram token rotation**
- Test: @BotFather `/revoke` → set new token in every deployment env store (not git) → restart Celery worker AND beat → verify old token `getMe` = 401, new = ok, existing linked chat still receives a message, no `api.telegram.org/bot` in fresh worker logs.
- Why human: Requires @BotFather owner access + deployment-env write + process restart. Code seal is complete and committed; only the live rotation is operator-pending.

**2. /dev/almanac visual pass**
- Test: Open the DEV gallery; confirm palette hexes + flat leaf hairlines, Playfair/JetBrains faces with ligatures OFF, FA/RTL full mirroring with tabular column-aligned Persian figures, settle ~1.4s no-overshoot count-up, and reduced-motion toggle snapping every helper to final state.
- Why human: jsdom cannot render fonts or perceive motion.

### Gaps Summary

No automated gaps. Every automated must-have across UITH-01/02/03 and the OPS-01 code seal verifies against the actual codebase: theme tokens/variants/augmentation, self-hosted faces (19 woff2, no CDN, Vazirmatn gap closed), the motion layer with a call-time reduced-motion final-state guard and a 1.4s no-overshoot settle, and the DEV-only tree-shaken gallery. Targeted suites (23 FE + 81 BE) are green, `npm run build` exits 0, and the production bundle contains no gallery reference. The two documented post-merge fixes (vite/client + `?raw` fonts test; theme-derived color assertions) are sound and confirmed. Two items remain that a background agent cannot perform — the OPS-01 live token rotation and the real-browser visual pass — both are expected human checkpoints, not implementation gaps. Status is `human_needed`.

---

_Verified: 2026-07-19T18:05:00Z_
_Verifier: Claude (gsd-verifier)_
