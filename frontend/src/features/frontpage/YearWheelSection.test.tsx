import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { formatMoney } from "../../lib/money/formatMoney";
import type { YearWheelData } from "../../lib/api/useYearWheel";
import { YearWheelSection } from "./YearWheelSection";

function renderWithProviders(ui: ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>{ui}</LocaleProvider>
    </I18nextProvider>,
  );
}

// 24 non-null, all-convertible figures (index 0 = فروردین) → the live wheel is safe to feed.
const FULL: YearWheelData = {
  income: [
    "1000000", "1200000", "900000", "1500000", "1100000", "1300000",
    "800000", "1400000", "1000000", "1600000", "1200000", "1700000",
  ],
  spend: [
    "600000", "1300000", "400000", "900000", "1500000", "700000",
    "500000", "1100000", "600000", "1000000", "800000", "1200000",
  ],
  current_month: 5,
  default_currency: "IRR",
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("YearWheelSection", () => {
  it("renders the LIVE YearWheel when income/spend are all convertible", () => {
    renderWithProviders(<YearWheelSection data={FULL} isError={false} />);
    // The frozen primitive renders role=img graphics (the wheel svg + focusable spokes); the
    // section's own fallback never does.
    expect(screen.getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("yearwheel-fallback")).not.toBeInTheDocument();
  });

  it("degrades to the a11y fallback table on isError and NEVER mounts the wheel", () => {
    renderWithProviders(<YearWheelSection data={undefined} isError />);
    // The fallback table is present; no null is fed to the frozen primitive (no wheel graphic).
    expect(screen.getByTestId("yearwheel-fallback")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    // 12 month rows render even with no data (every cell an em-dash).
    expect(screen.getAllByTestId("yearwheel-fallback-row")).toHaveLength(12);
  });

  it("degrades to the fallback (em-dash for the null cell) when ANY figure is null", () => {
    const withNull: YearWheelData = {
      ...FULL,
      // A single missing FX pivot (D-01a) forces the whole section to the fallback table.
      spend: FULL.spend.map((v, i) => (i === 4 ? null : v)),
    };
    renderWithProviders(<YearWheelSection data={withNull} isError={false} />);
    expect(screen.getByTestId("yearwheel-fallback")).toBeInTheDocument();
    // The frozen primitive is never mounted (no null crosses the boundary).
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    // The Mordad (index 4) spend cell shows the neutral em-dash; its income (present) still formats.
    const rows = screen.getAllByTestId("yearwheel-fallback-row");
    expect(rows[4].textContent).toContain("—");
    expect(rows[4].textContent).toContain(formatMoney("1100000", "IRR", "en"));
  });
});
