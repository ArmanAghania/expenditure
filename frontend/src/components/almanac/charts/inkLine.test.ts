import { describe, expect, it } from "vitest";
import { chartsGridClasses } from "@mui/x-charts/ChartsGrid";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import { lineClasses } from "@mui/x-charts";
import { createAppTheme } from "../../../theme";
import { almanacChartSx, inkLineSeries } from "./inkLine";

// inkLine is a PURE config (theme -> sx / series shape) — no RTL/provider harness
// needed. Build a real theme via createAppTheme and assert the produced object shape
// (UICO-03 / D-02: config only, the live charts adopt it in Ph15+).
const theme = createAppTheme("ltr");

describe("almanacChartSx", () => {
  const sx = almanacChartSx(theme) as Record<string, Record<string, unknown>>;

  it("draws a leaf hairline grid (stroke = leaf token, 1px)", () => {
    const grid = sx[`& .${chartsGridClasses.line}`];
    expect(grid.stroke).toBe(theme.palette.leaf.main);
    expect(grid.strokeWidth).toBe(1);
  });

  it("binds every color to a theme token — no raw hex leaks", () => {
    const axisLine = sx[`& .${axisClasses.line}`];
    const tick = sx[`& .${axisClasses.tick}`];
    const tickLabel = sx[`& .${axisClasses.tickLabel}`];
    expect(axisLine.stroke).toBe(theme.palette.leaf.main);
    expect(tick.stroke).toBe(theme.palette.text.disabled); // faint axes
    expect(tickLabel.fill).toBe(theme.palette.text.secondary);
  });

  it("types the axis tick labels on the mono figure stack", () => {
    const tickLabel = sx[`& .${axisClasses.tickLabel}`];
    expect(String(tickLabel.fontFamily)).toContain("JetBrains Mono");
  });

  it("is merge-safe — spreads ALONGSIDE the existing approx-dash sx without clobbering", () => {
    // The Ph15 adoption contract: a screen spreads almanacChartSx next to its own
    // selectors (Trend.tsx's approx-dash segment). Both keys must survive the spread.
    const approxKey = `& .${lineClasses.line}[data-series-id="approx"]`;
    const merged = {
      ...almanacChartSx(theme),
      [approxKey]: { strokeDasharray: "6 5", opacity: 0.5 },
    } as Record<string, Record<string, unknown>>;
    // the ink-line grid still there...
    expect(merged[`& .${chartsGridClasses.line}`].stroke).toBe(theme.palette.leaf.main);
    // ...and the screen's own approx-dash selector is NOT dropped.
    expect(merged[approxKey].strokeDasharray).toBe("6 5");
  });
});

describe("inkLineSeries", () => {
  const series = inkLineSeries(theme);

  it("uses an IVORY ink stroke — NOT gold (gold is the endpoint only)", () => {
    expect(series.color).toBe(theme.palette.text.primary);
    expect(series.color).not.toBe(theme.palette.gold.main);
  });

  it("renders a single gold endpoint mark via showMark:'end'", () => {
    expect(series.showMark).toBe("end");
    expect(series.mark.shape).toBe("circle");
    expect(series.mark.fillColor).toBe(theme.palette.gold.main);
    expect(series.mark.strokeColor).toBe(theme.palette.gold.main);
  });
});
