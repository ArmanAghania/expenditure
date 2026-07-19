import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../../features/locale/LocaleProvider";
import { formatMoney } from "../../lib/money/formatMoney";
import { subtractDecimals } from "../../features/assets/decimalMath";
import { draw } from "../../motion";
import { YearWheel, spokeAngleDeg } from "./YearWheel";

// Spy on the real `draw` (call-through) so the petal draw-in contract is provable: on mount
// draw runs against ".yw-petal"; under reduced-motion its guard still snaps every petal to its
// final (fully-drawn) state and every petal stays in the DOM.
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    draw: vi.fn((...args: Parameters<typeof actual.draw>) => actual.draw(...args)),
  };
});

// setup.ts's shared matchMedia stub ALWAYS returns matches:false, so a reduce=TRUE case needs a
// per-test override read at the helper's CALL time (settle.test.ts idiom).
function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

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

// Start every test from a known LTR/en baseline so a prior fa test can't leak its
// direction into the direction-sensitive draw()/season-label assertions.
beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(draw).mockClear();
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

describe("YearWheel — SVG geometry (Task 2)", () => {
  it("renders 24 petals (12 gold income + 12 turq spend) with the yw-petal class", () => {
    const { container } = renderWithProviders(
      <YearWheel income={INCOME} spend={SPEND} currentMonth={5} />,
    );
    expect(container.querySelectorAll(".yw-petal")).toHaveLength(24);
    expect(container.querySelectorAll(".yw-petal-income")).toHaveLength(12);
    expect(container.querySelectorAll(".yw-petal-spend")).toHaveLength(12);
  });

  it("draws petals via draw('.yw-petal', { direction }) on mount", () => {
    renderWithProviders(<YearWheel income={INCOME} spend={SPEND} currentMonth={5} />);
    expect(vi.mocked(draw)).toHaveBeenCalledWith(
      ".yw-petal",
      expect.objectContaining({ direction: "ltr" }),
    );
  });

  it("makes every spoke keyboard-focusable with a per-spoke aria-label", () => {
    const { container } = renderWithProviders(
      <YearWheel income={INCOME} spend={SPEND} currentMonth={5} />,
    );
    const spokes = container.querySelectorAll(".yw-spoke");
    expect(spokes).toHaveLength(12);
    spokes.forEach((spoke) => {
      expect(spoke.getAttribute("tabindex")).toBe("0");
      expect(spoke.getAttribute("aria-label")).toBeTruthy();
    });
  });

  it("lights ONLY the current month spoke", () => {
    const { container } = renderWithProviders(
      <YearWheel income={INCOME} spend={SPEND} currentMonth={5} />,
    );
    const lit = container.querySelectorAll(".yw-spoke.yw-lit");
    expect(lit).toHaveLength(1);
    // currentMonth is 1-based (1 = فروردین); month 5 = index 4.
    expect((lit[0] as HTMLElement).dataset.monthIndex).toBe("4");
  });

  it("labels four season quadrants", () => {
    const { container } = renderWithProviders(
      <YearWheel income={INCOME} spend={SPEND} currentMonth={5} />,
    );
    expect(container.querySelectorAll(".yw-season-label")).toHaveLength(4);
    expect(screen.getByText("Spring")).toBeInTheDocument();
    expect(screen.getByText("Summer")).toBeInTheDocument();
    expect(screen.getByText("Autumn")).toBeInTheDocument();
    expect(screen.getByText("Winter")).toBeInTheDocument();
  });

  it("mirrors month order under RTL by flipping the spoke angle sign (not scaleX)", () => {
    // Pure geometry: فروردین (index 0) stays at the top (-90°) in both directions; a later
    // month flips sign so the sequence reads counter-clockwise in RTL (angleDir = -1).
    expect(spokeAngleDeg(0, "ltr")).toBe(-90);
    expect(spokeAngleDeg(0, "rtl")).toBe(-90);
    expect(spokeAngleDeg(3, "ltr")).toBe(0);
    expect(spokeAngleDeg(3, "rtl")).toBe(-180);
    // The RTL angle is the LTR angle reflected about the vertical (-90°) axis.
    expect(spokeAngleDeg(3, "rtl") + 90).toBe(-(spokeAngleDeg(3, "ltr") + 90));
  });

  it("renders every petal statically at full state under reduced motion", () => {
    stubReducedMotion(true);
    const { container } = renderWithProviders(
      <YearWheel income={INCOME} spend={SPEND} currentMonth={5} />,
    );
    // draw() still runs; its reduced-motion guard snaps petals to their final (fully drawn)
    // state — every petal remains in the DOM, none dropped because motion is off.
    expect(vi.mocked(draw)).toHaveBeenCalledWith(
      ".yw-petal",
      expect.objectContaining({ direction: "ltr" }),
    );
    expect(container.querySelectorAll(".yw-petal")).toHaveLength(24);
  });
});
