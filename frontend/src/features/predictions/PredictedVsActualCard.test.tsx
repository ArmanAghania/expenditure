import { describe, expect, it, beforeAll, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enPredictions from "../../i18n/locales/en/predictions.json";
import faPredictions from "../../i18n/locales/fa/predictions.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { SpendForecastRow } from "../../lib/api/useSpendForecast";
import { PredictedVsActualCard } from "./PredictedVsActualCard";
import { createAppTheme } from "../../theme";

// The delta-only-color + neutral-value + per-category-empty contract (UI-SPEC §3a /
// §Color, 11-VALIDATION UI(PRED-02)) proven against the real card. The predictions
// namespace is registered in i18n/index.ts by the wiring plan (11-08); until then the
// component tests seed it directly so the card renders its real localized copy.

// Derive the semantic delta colors from the LIVE almanac theme so these
// assertions track the design system: v1.1's dark palette (Phase 13) supersedes
// the v1.0 light defaults, and error.main is now the almanac garnet. The
// component's behavior is unchanged (over→error.main, under→success.main) — only
// the theme's resolution of those tokens moved from light to dark.
const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const { palette: almanacPalette } = createAppTheme("ltr");
const ATTENTION = hexToRgb(almanacPalette.error.main); // over-budget (error.main = almanac garnet)
const POSITIVE = hexToRgb(almanacPalette.success.main); // under-budget (success.main)

beforeAll(() => {
  i18n.addResourceBundle("en", "predictions", enPredictions, true, true);
  i18n.addResourceBundle("fa", "predictions", faPredictions, true, true);
});

afterEach(async () => {
  await i18n.changeLanguage("en");
});

function renderCard(rows: SpendForecastRow[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <PredictedVsActualCard rows={rows} currency="IRR" />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const OVER: SpendForecastRow = {
  category: 1,
  category_name: "Groceries",
  predicted: "100",
  actual: "150",
  delta: "50",
};
const UNDER: SpendForecastRow = {
  category: 2,
  category_name: "Transport",
  predicted: "200",
  actual: "170",
  delta: "-30",
};
const PARITY: SpendForecastRow = {
  category: 3,
  category_name: "Rent",
  predicted: "500",
  actual: "500",
  delta: "0",
};
const NO_PREDICTION: SpendForecastRow = {
  category: 4,
  category_name: "Dining",
  predicted: null,
  actual: null,
  delta: null,
};

// Two rows whose predicted figures both exceed Number.MAX_SAFE_INTEGER (2^53): a JS
// float sum would round-trip through 9007199254740992 and land on ...984, so asserting
// the exact ...986 proves the total is BigInt-summed (addDecimals), never a float.
const HUGE_A: SpendForecastRow = {
  category: 10,
  category_name: "Alpha",
  predicted: "9007199254740993",
  actual: "0",
  delta: "9007199254740993",
};
const HUGE_B: SpendForecastRow = {
  category: 11,
  category_name: "Beta",
  predicted: "9007199254740993",
  actual: "0",
  delta: "9007199254740993",
};

describe("PredictedVsActualCard", () => {
  it("colors an OVER-budget delta with the Attention token and a leading +", () => {
    renderCard([OVER]);
    const delta = screen.getByText(/\+IRR 50 over/).closest("p");
    expect(delta).not.toBeNull();
    expect(delta).toHaveStyle({ color: ATTENTION });
  });

  it("colors an UNDER-budget delta with the Positive token and a leading −", () => {
    renderCard([UNDER]);
    // U+2212 minus in the copy template.
    const delta = screen.getByText(/−IRR 30 under/).closest("p");
    expect(delta).not.toBeNull();
    expect(delta).toHaveStyle({ color: POSITIVE });
  });

  it("renders parity as a NEUTRAL 'On track' with no sign glyph and no budget color", () => {
    renderCard([PARITY]);
    const onTrack = screen.getByText(/on track/i).closest("p");
    expect(onTrack).not.toBeNull();
    expect(onTrack).not.toHaveStyle({ color: ATTENTION });
    expect(onTrack).not.toHaveStyle({ color: POSITIVE });
    // No signed delta figure is present at parity.
    expect(screen.queryByText(/over|under/i)).not.toBeInTheDocument();
  });

  it("keeps the predicted + actual VALUE figures neutral (never budget-colored)", () => {
    // Two rows so the per-row figures never collide with the summed total inside
    // the table; the chart's own axis ticks live outside the forecast-table scope.
    renderCard([OVER, UNDER]);
    const table = within(screen.getByTestId("forecast-table"));
    const predicted = table.getByText("IRR 100").closest(".figure");
    expect(predicted).not.toBeNull();
    expect(predicted).not.toHaveStyle({ color: ATTENTION });
    expect(predicted).not.toHaveStyle({ color: POSITIVE });
    // Both value figures render via formatMoney as neutral ivory cells.
    expect(table.getByText("IRR 150")).toBeInTheDocument();
  });

  it("sums predicted vs actual into a gold total row (predictions:total)", () => {
    // total predicted 100+200 = 300; total actual 150+170 = 320 — decimal-exact.
    renderCard([OVER, UNDER]);
    const table = within(screen.getByTestId("forecast-table"));
    expect(table.getByText(/^Total$/)).toBeInTheDocument();
    expect(table.getByText("IRR 300")).toBeInTheDocument();
    expect(table.getByText("IRR 320")).toBeInTheDocument();
  });

  it("renders a category with no prediction as a neutral empty row, not a zero bar (PRED-01)", () => {
    renderCard([OVER, NO_PREDICTION]);
    expect(screen.getByText(/not enough history to predict yet/i)).toBeInTheDocument();
    // The no-prediction category name is shown, but it carries no delta figure.
    expect(screen.getByText("Dining")).toBeInTheDocument();
  });

  it("formats money with Persian digits under the fa locale (via formatMoney)", async () => {
    await i18n.changeLanguage("fa");
    renderCard([OVER]);
    // The fa over-budget delta ("{{amount}}+ بیشتر") renders, and its magnitude routes
    // through formatMoney -> Persian digits (never ASCII).
    const delta = screen.getByText(/بیشتر/).closest("p");
    expect(delta).not.toBeNull();
    expect(delta?.textContent ?? "").toMatch(/[۰-۹]/);
  });

  it("still renders the @mui/x-charts BarChart alongside the table (D-02 kept)", () => {
    // D-02: the chart is KEPT (not dropped) shown alongside the D-01 ledger table.
    const { container } = renderCard([OVER, UNDER]);
    expect(container.querySelector("svg")).not.toBeNull();
    // The table is present too — the two coexist.
    expect(screen.getByTestId("forecast-table")).toBeInTheDocument();
  });

  it("sums the gold total row decimal-exact for very large IRR (never a float)", async () => {
    await i18n.changeLanguage("en");
    renderCard([HUGE_A, HUGE_B]);
    const table = within(screen.getByTestId("forecast-table"));
    // 9007199254740993 + 9007199254740993 = 18014398509481986 (exact); a float sum
    // would give ...984. The exact grouped string proves the BigInt path.
    expect(table.getByText("IRR 18,014,398,509,481,986")).toBeInTheDocument();
  });

  it("degrades the total to an em-dash when a contribution is null (never a false 0)", async () => {
    await i18n.changeLanguage("en");
    renderCard([OVER, NO_PREDICTION]);
    const totalRow = screen.getByText(/^Total$/).closest(".ledger-total-row") as HTMLElement;
    expect(totalRow).not.toBeNull();
    // Both summed columns include NO_PREDICTION's null → indeterminate → em-dash, never 0.
    expect(within(totalRow).getAllByText("—").length).toBeGreaterThanOrEqual(1);
  });

  it("wraps fa-locale figures in <bdi> with Persian numerals", async () => {
    await i18n.changeLanguage("fa");
    renderCard([OVER, UNDER]);
    const table = within(screen.getByTestId("forecast-table"));
    // The predicted 100 cell renders "۱۰۰ ریال" inside a <bdi> (RTL-isolated numeral).
    const figure = table.getByText(/۱۰۰/);
    expect(figure.tagName.toLowerCase()).toBe("bdi");
    expect(figure.textContent ?? "").toMatch(/[۰-۹]/);
  });
});
