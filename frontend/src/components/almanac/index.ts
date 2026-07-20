// components/almanac — the barrel for the v1.1 "almanac" design-system primitives (UICO-01/02/03).
//
// This is the SINGLE import surface Phases 15–18 compose from: downstream screens import
// `{ StatFigure, LedgerTable, YearWheel, ... }` from "components/almanac" rather than reaching
// into individual module files. Every primitive is a NAMED export (verified against each source
// module); the chart layer re-exports both the reusable config (almanacChartSx / inkLineSeries)
// and the demo wrapper (InkLineChart). Types are re-exported alongside their components so
// consumers get prop shapes from the same surface.

export { StatFigure, type StatFigureProps } from "./StatFigure";
export { Masthead, type MastheadProps } from "./Masthead";
export { Stamp, type StampProps, type StampTone } from "./Stamp";
export {
  LedgerTable,
  type LedgerTableProps,
  type LedgerEntry,
  type LedgerColumn,
} from "./LedgerTable";
export { LedgerRow, type LedgerRowProps, type LedgerMiniBar } from "./LedgerRow";
export {
  DestructiveConfirmDialog,
  type DestructiveConfirmDialogProps,
} from "./DestructiveConfirmDialog";
export { YearWheel, spokeAngleDeg, type YearWheelProps } from "./YearWheel";

// Chart layer (UICO-03): the reusable ink-line config + the DEV-only demo wrapper.
export { almanacChartSx, inkLineSeries } from "./charts/inkLine";
export { InkLineChart, type InkLineChartProps } from "./charts/InkLineChart";
// Almanac BarChart treatment (D-02): reuses almanacChartSx (grid+axis) + new bar series colors.
export { almanacBarChartSx, almanacBarSeries } from "./charts/almanacBar";
