import { describe, expect, it } from "vitest";
import { chartsGridClasses } from "@mui/x-charts/ChartsGrid";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import { createAppTheme } from "../../../theme";
import { almanacBarChartSx, almanacBarSeries } from "./almanacBar";

// almanacBar is a PURE config (theme -> sx / series colors) — no RTL/provider
// harness needed. Build a real theme via createAppTheme and assert the produced
// object shape (D-02: the almanac BarChart treatment, distinct from the ink-line
// line decorator).
const theme = createAppTheme("ltr");

describe("almanacBarChartSx", () => {
  const sx = almanacBarChartSx(theme) as Record<string, Record<string, unknown>>;

  it("reuses the shared leaf hairline grid (chart-type-agnostic grid+axis)", () => {
    const grid = sx[`& .${chartsGridClasses.line}`];
    expect(grid.stroke).toBe(theme.palette.leaf.main);
    expect(grid.strokeWidth).toBe(1);
  });

  it("reuses the minimal leaf axes + mono tick labels from almanacChartSx", () => {
    const axisLine = sx[`& .${axisClasses.line}`];
    const tickLabel = sx[`& .${axisClasses.tickLabel}`];
    expect(axisLine.stroke).toBe(theme.palette.leaf.main);
    expect(tickLabel.fill).toBe(theme.palette.text.secondary);
    expect(String(tickLabel.fontFamily)).toContain("JetBrains Mono");
  });
});

describe("almanacBarSeries", () => {
  const series = almanacBarSeries(theme);

  it("maps predicted to the neutral faint reference token", () => {
    expect(series.predicted).toBe(theme.palette.text.disabled);
  });

  it("maps actual to the turq data-series token (never alarm-red)", () => {
    expect(series.actual).toBe(theme.palette.turq.main);
    expect(series.actual).not.toBe(theme.palette.error.main);
  });
});
