import { LineChart } from "@mui/x-charts";
import { useTheme } from "@mui/material/styles";
import { almanacChartSx, inkLineSeries } from "./inkLine";

// InkLineChart (UICO-03 demo wrapper) — a thin LineChart that composes the reusable
// ink-line config (almanacChartSx + inkLineSeries) so the /dev/almanac gallery can show
// the treatment (leaf hairline grid, ivory stroke, single gold endpoint) against a clean
// demo series.
//
// CONFIG-ONLY / D-02: this is the demo composition — the live screens (Trend.tsx /
// PredictedVsActualCard.tsx) are NOT edited this phase; they adopt the raw config (not
// necessarily this wrapper) in Ph15+. The gold endpoint sits on the single "exact" series
// (its last point is the newest — Pitfall 5). valueFormatter is forwarded UNCHANGED so the
// caller's formatMoney (Decimal) numeral path is preserved — the wrapper never re-computes.

export interface InkLineChartProps {
  /** Plot values (Number for geometry only — a null is a GAP, never a false 0). */
  data: (number | null)[];
  /** X-axis categories in explicit chronological order (RTL mirrors the frame, not time). */
  xData: (string | number)[];
  /** Forwarded to the series unchanged — route figures through formatMoney at the caller. */
  valueFormatter?: (value: number | null, context: { dataIndex: number }) => string;
  height?: number;
}

const DEFAULT_HEIGHT = 300;

export function InkLineChart({
  data,
  xData,
  valueFormatter,
  height = DEFAULT_HEIGHT,
}: InkLineChartProps) {
  const theme = useTheme();
  return (
    <LineChart
      height={height}
      margin={{ left: 8, right: 8 }}
      grid={{ horizontal: true }}
      sx={almanacChartSx(theme)}
      xAxis={[{ data: xData, scaleType: "point" }]}
      series={[
        {
          id: "exact",
          data,
          valueFormatter,
          ...inkLineSeries(theme),
        },
      ]}
    />
  );
}
