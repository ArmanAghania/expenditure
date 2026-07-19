---
phase: 14-signature-primitives
plan: 01
subsystem: ui
tags: [mui, theme, design-system, dialog, button, almanac, wcag]

# Dependency graph
requires:
  - phase: 13-ui-design-contract
    provides: almanac palette/type-scale/tokens + MuiPaper/MuiDivider hairline overrides + primary.main=turq interim
provides:
  - MuiButton override finalizing D-14-01 (outlined manuscript default / turq contained primary / garnet destructive / no gold fill)
  - MuiCard / MuiChip / MuiDialogTitle panel + leaf-hairline overrides
  - Reusable presentational DestructiveConfirmDialog in components/almanac/
  - theme.test assertions locking the D-14-01 button rules
affects: [phase-15, phase-16, phase-17, phase-18, ledger-delete, ui-primitives]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Theme-level component restyle via createAppTheme components slot (({ theme }) => ({...})) — no wrapper files"
    - "Reusable data-agnostic confirm Dialog: all copy/callbacks via props, mutates nothing"

key-files:
  created:
    - frontend/src/components/almanac/DestructiveConfirmDialog.tsx
    - frontend/src/components/almanac/DestructiveConfirmDialog.test.tsx
  modified:
    - frontend/src/theme/index.ts
    - frontend/src/theme/theme.test.ts

key-decisions:
  - "MuiCard override pins shape.borderRadius explicitly rather than adding a redundant border (MuiPaper already supplies the leaf hairline)"
  - "Dialog restyle applied via MuiDialogTitle serif sectionHeading; Dialog paper inherits MuiPaper panel — no MuiDialog paper override needed"
  - "DestructiveConfirmDialog carries no i18n/query/network surface — consuming screens supply real copy + mutation handlers in Ph17"

patterns-established:
  - "Button semantics are theme-inherited: screens get outlined manuscript default / turq contained primary for free"
  - "Garnet destructive confirm = color=error variant=contained inside a Dialog (canonical from DeleteAttachmentConfirm)"

requirements-completed: [UICO-01]

# Metrics
duration: 12min
completed: 2026-07-19
---

# Phase 14 Plan 01: Signature Primitives (theme overrides + DestructiveConfirmDialog) Summary

**Finalized D-14-01 in the theme (outlined manuscript Button default, turq contained primary, garnet destructive, gold-filled banned) plus Card/Chip/Dialog panel-hairline overrides, and shipped the reusable presentational DestructiveConfirmDialog.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-19T19:53:00Z
- **Completed:** 2026-07-19T19:57:00Z
- **Tasks:** 2 (Task 2 via TDD: RED → GREEN)
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments
- Extended `createAppTheme` `components` with `MuiButton` (D-14-01 finalization), `MuiCard`, `MuiChip`, and `MuiDialogTitle` overrides — every color bound to `theme.palette.*`, zero raw hex, logical props only.
- Ordinary Button now renders outlined leaf-hairline + ivory text by default; contained/`primary` stays turq/ink (Phase-13 interim finalized, commented); garnet destructive; no gold-filled variant.
- Shipped `components/almanac/DestructiveConfirmDialog.tsx` — a data-agnostic garnet-confirm Dialog taking title/body/labels/callbacks via props, busy-gating both buttons.
- Added `theme.test` assertions locking the button rules (outlined border = `leaf.main`, `primary.main` = turq ≠ gold) plus Chip/Dialog/Card override presence.
- Zero new npm dependency; `tsc --noEmit` clean; all theme + dialog tests green (17 passing across the two files).

## Task Commits

Each task committed atomically:

1. **Task 1: Extend theme components (Button/Card/Chip/Dialog) per D-14-01** - `38e0930` (feat)
2. **Task 2: DestructiveConfirmDialog + theme-override assertions (TDD)**
   - RED: `9fc4295` (test) — failing colocated dialog test
   - GREEN: `fe43530` (feat) — component + theme.test assertions

_No REFACTOR commit needed — GREEN implementation was already minimal/clean._

## Files Created/Modified
- `frontend/src/theme/index.ts` - Added MuiButton/MuiCard/MuiChip/MuiDialogTitle overrides in the existing components block.
- `frontend/src/theme/theme.test.ts` - Added D-14-01 Button/surface override assertions.
- `frontend/src/components/almanac/DestructiveConfirmDialog.tsx` - Reusable presentational garnet-confirm Dialog.
- `frontend/src/components/almanac/DestructiveConfirmDialog.test.tsx` - Colocated behavior test (render/callbacks/busy/garnet class).

## Decisions Made
- MuiCard override pins `theme.shape.borderRadius` only; the leaf hairline + `backgroundImage: none` already come from the inherited MuiPaper override, so duplicating the border was avoided.
- Dialog treatment applied at `MuiDialogTitle` (serif `sectionHeading`) instead of a MuiDialog paper override — the Dialog paper is already MuiPaper-themed.
- DestructiveConfirmDialog is fully presentational (props-only); real i18n copy and the delete mutation are the consumer's responsibility (Phase 17).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected the garnet-class test assertion to this MUI version's class names**
- **Found during:** Task 2 (GREEN)
- **Issue:** The RED test asserted the combined class `MuiButton-containedError`, but the installed MUI emits `MuiButton-contained` and `MuiButton-colorError` as separate classes, so the (correct) component failed the assertion.
- **Fix:** Split the assertion to match both `MuiButton-contained` and `MuiButton-colorError`. Component code unchanged — it was already correct.
- **Files modified:** frontend/src/components/almanac/DestructiveConfirmDialog.test.tsx
- **Verification:** Both test files green (17 passing).
- **Committed in:** fe43530 (Task 2 GREEN commit)

---

**Total deviations:** 1 auto-fixed (1 test-assertion bug)
**Impact on plan:** No scope change; corrected a test-only expectation to the actual MUI class output. No production code affected.

## Issues Encountered
None beyond the deviation above.

## Threat Surface
No new trust boundary introduced (per plan threat model). T-14-01-01 (zero-new-dependency supply-chain gate) satisfied: `git diff frontend/package.json frontend/package-lock.json` shows no changes. T-14-01-03 (a11y contrast) unchanged — ink-on-turq / ink-on-garnet fills carry over the Phase-13 verified pairs.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Every Phase 15–18 screen inherits the finalized Button/surface treatment from the theme automatically.
- The reusable DestructiveConfirmDialog is ready for Phase 17 ledger deletes to supply i18n copy + a mutation handler.

---
*Phase: 14-signature-primitives*
*Completed: 2026-07-19*

## Self-Check: PASSED

All 4 created/modified source files present; all 3 task commits (38e0930, 9fc4295, fe43530) exist in git history.
