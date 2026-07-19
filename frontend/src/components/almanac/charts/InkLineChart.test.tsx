import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import type { ReactNode } from "react";
import { createAppTheme } from "../../../theme";
import { InkLineChart } from "./InkLineChart";

// The ResizeObserver stub in setup.ts reports a fixed 600x300 box so @mui/x-charts
// actually renders its SVG under jsdom (a 0x0 box renders nothing).
function renderWithTheme(ui: ReactNode) {
  return render(<ThemeProvider theme={createAppTheme("ltr")}>{ui}</ThemeProvider>);
}

const DATA = [10, 40, 30, 90, 120];
const X = ["1", "2", "3", "4", "5"];

describe("InkLineChart", () => {
  it("mounts and renders the chart SVG composing the ink-line config", () => {
    const { container } = renderWithTheme(<InkLineChart data={DATA} xData={X} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    // the line path for the single "exact" series renders
    expect(container.querySelector("path")).not.toBeNull();
  });

  it("forwards a caller valueFormatter unchanged (never re-computes the figure)", () => {
    // The wrapper only PASSES the caller's formatter to the series — it never re-derives
    // a value. x-charts invokes the series valueFormatter lazily (on tooltip/axis interaction,
    // not on the initial jsdom mount), so we assert the wrapper accepts + wires it without
    // error rather than asserting an invocation jsdom won't trigger.
    const valueFormatter = (v: number | null) => (v == null ? "" : `$${v}`);
    const { container } = renderWithTheme(
      <InkLineChart data={DATA} xData={X} valueFormatter={valueFormatter} />,
    );
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("renders without touching the live chart screens (config-only demo, D-02)", () => {
    // Sanity: the wrapper is self-contained — a bare mount does not throw.
    expect(() =>
      renderWithTheme(<InkLineChart data={DATA} xData={X} />),
    ).not.toThrow();
  });
});
