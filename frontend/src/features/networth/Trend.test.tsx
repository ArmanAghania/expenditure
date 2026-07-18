import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { NetWorthTrend } from "../../lib/api/useNetWorth";
import { Trend } from "./Trend";

// The chart's own honesty logic -- the approximate/exact split at exact_from, the y=0
// reference line so a NEGATIVE point isn't clamped, the boundary caption, and the
// <2-point empty state -- runs for real against a mocked useNetWorthTrendQuery. The
// LineChart renders its SVG under the ResizeObserver stub (test/setup.ts) so we can
// assert the split series + both reference lines actually mount.
const h = vi.hoisted(() => ({
  data: undefined as NetWorthTrend | undefined,
  isLoading: false,
  isError: false,
}));

vi.mock("../../lib/api/useNetWorth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useNetWorth")>();
  return {
    ...actual,
    useNetWorthTrendQuery: () => ({
      data: h.data,
      isLoading: h.isLoading,
      isError: h.isError,
    }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function renderTrend() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <Trend />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("Trend", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.data = undefined;
    h.isLoading = false;
    h.isError = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the insufficient-history empty message below ~2 points", () => {
    h.data = {
      default_currency: "IRR",
      exact_from: null,
      points: [{ date: "2026-01-01", value: "1000", approximate: false }],
    };
    renderTrend();
    expect(
      screen.getByText(/not enough history yet to show a trend/i),
    ).toBeInTheDocument();
    // No chart / caption when there is nothing to draw.
    expect(screen.queryByText(/exact from/i)).not.toBeInTheDocument();
  });

  it("splits the line at exact_from into a dashed APPROXIMATE + solid EXACT segment with a boundary caption", () => {
    h.data = {
      default_currency: "IRR",
      exact_from: "2026-03-01",
      points: [
        { date: "2026-01-01", value: "1000", approximate: true },
        { date: "2026-02-01", value: "2000", approximate: true },
        { date: "2026-03-01", value: "3000", approximate: false },
        { date: "2026-04-01", value: "4000", approximate: false },
      ],
    };
    const { container } = renderTrend();

    // Both segments render as distinct series so the pre-boundary region can be
    // dashed + reduced-opacity (data-series-id emitted by @mui/x-charts LineElement).
    expect(container.querySelector('[data-series-id="approx"]')).not.toBeNull();
    expect(container.querySelector('[data-series-id="exact"]')).not.toBeNull();

    // A VERTICAL boundary reference line sits at exact_from.
    expect(
      container.querySelector(".MuiChartsReferenceLine-vertical"),
    ).not.toBeNull();

    // The honest "exact from {date}" + "approximate before {date}" captions.
    expect(screen.getByText(/exact from/i)).toBeInTheDocument();
    expect(screen.getByText(/approximate before/i)).toBeInTheDocument();
  });

  it("draws a y=0 reference line and a NEGATIVE point is formatted with a minus (never clamped)", () => {
    h.data = {
      default_currency: "IRR",
      exact_from: "2026-01-01",
      points: [
        { date: "2026-01-01", value: "5000", approximate: false },
        { date: "2026-02-01", value: "-3000", approximate: false },
        { date: "2026-03-01", value: "8000", approximate: false },
      ],
    };
    const { container } = renderTrend();

    // The y=0 divider so negative dips are legible below it.
    expect(
      container.querySelector(".MuiChartsReferenceLine-horizontal"),
    ).not.toBeNull();

    // The negative extent is honored by the axis: a tick label carries a signed
    // (minus) money string via formatMoney -- proof the value is NOT clamped to 0.
    const tickLabels = Array.from(
      container.querySelectorAll(".MuiChartsAxis-tickLabel"),
    ).map((el) => el.textContent ?? "");
    expect(tickLabels.some((label) => label.includes("-"))).toBe(true);
  });

  it("renders a NULL-value point as a gap, never a false 0 dip, and never crashes (WR-01)", () => {
    // A point whose as-of pivot rate is missing arrives as value:null. Number(null)===0
    // would plot a dramatic crash-to-zero dip; instead the point must be a gap and the
    // axis extent must reflect only the real (non-null) values (~1000..3000, no 0 floor).
    h.data = {
      default_currency: "IRR",
      exact_from: "2026-01-01",
      points: [
        { date: "2026-01-01", value: "1000", approximate: false },
        { date: "2026-02-01", value: null, approximate: false },
        { date: "2026-03-01", value: "3000", approximate: false },
      ],
    };
    const { container } = renderTrend();

    // The chart mounted (no crash from a null value in the data or a hovered tooltip).
    expect(container.querySelector('[data-series-id="exact"]')).not.toBeNull();
    // No axis tick sits at 0: the null point is a gap, not a plotted zero (a 0 dip would
    // pull the y-domain down to a "0"/"IRR 0" tick). The domain stays within the real data.
    const tickLabels = Array.from(
      container.querySelectorAll(".MuiChartsAxis-tickLabel"),
    ).map((el) => el.textContent ?? "");
    expect(tickLabels).not.toContain("IRR 0");
  });
});
