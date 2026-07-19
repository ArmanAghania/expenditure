import { afterEach, describe, expect, it } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../../features/locale/LocaleProvider";
import { formatMoney } from "../../lib/money/formatMoney";
import { subtractDecimals } from "../../features/assets/decimalMath";
import { YearWheel } from "./YearWheel";

function renderWithProviders(ui: ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>{ui}</LocaleProvider>
    </I18nextProvider>,
  );
}

// 12 months of Decimal-string income/spend (index 0 = فروردین).
const INCOME = [
  "1000000", "1200000", "900000", "1500000", "1100000", "1300000",
  "800000", "1400000", "1000000", "1600000", "1200000", "1700000",
];
const SPEND = [
  "600000", "1300000", "400000", "900000", "1500000", "700000",
  "500000", "1100000", "600000", "1000000", "800000", "1200000",
];

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("YearWheel — a11y core (Task 1)", () => {
  it("renders an always-in-DOM 12-row {income,spend,net} table in the wheel view", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    const rows = within(table).getAllByTestId("yw-data-row");
    expect(rows).toHaveLength(12);
  });

  it("keeps the sr-only table in the DOM without display:none (clip technique)", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    const container = screen.getByTestId("yw-table-container");
    expect(container).toBeInTheDocument();
    expect(container).not.toHaveStyle({ display: "none" });
  });

  it("computes each month's net as subtractDecimals(income, spend)", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    const rows = screen.getAllByTestId("yw-data-row");
    // The net cell is the last cell of each row; scope to the row so a coincidentally-equal
    // income/spend figure elsewhere in the table doesn't ambiguate the match.
    const netCell = (i: number) => within(rows[i]).getAllByRole("cell").at(-1) as HTMLElement;
    // Month 1 (index 0): 1000000 - 600000 = 400000.
    const net0 = subtractDecimals(INCOME[0], SPEND[0]);
    expect(net0).toBe("400000");
    expect(netCell(0)).toHaveTextContent(formatMoney(net0, "IRR", "en"));
    // A net that goes NEGATIVE (index 4: 1100000 - 1500000 = -400000) is shown, not clamped.
    const net4 = subtractDecimals(INCOME[4], SPEND[4]);
    expect(net4).toBe("-400000");
    expect(netCell(4)).toHaveTextContent(formatMoney(net4, "IRR", "en"));
  });

  it("gives the SVG role=img and a non-empty aria-label year summary", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    const img = screen.getByRole("img", { name: /financial year/i });
    expect(img.tagName.toLowerCase()).toBe("svg");
    expect(img.getAttribute("aria-label")).toBeTruthy();
  });

  it("switches to the tabular view via a visible toggle", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    expect(screen.getByRole("img", { name: /financial year/i })).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: /show data table/i });
    fireEvent.click(toggle);
    const container = screen.getByTestId("yw-table-container");
    expect(container).not.toHaveStyle({ clipPath: "inset(50%)" });
    expect(screen.queryByRole("img", { name: /financial year/i })).not.toBeInTheDocument();
  });

  it("renders Persian digits in fa, <bdi>-wrapped figures", async () => {
    await i18n.changeLanguage("fa");
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    const figure = screen.getAllByText(formatMoney(INCOME[0], "IRR", "fa"))[0];
    expect(figure).toBeInTheDocument();
    expect(figure.tagName.toLowerCase()).toBe("bdi");
  });
});
