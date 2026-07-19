import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../../features/locale/LocaleProvider";
import { createAppTheme } from "../../theme";
import { formatMoney } from "../../lib/money/formatMoney";
import { settle } from "../../motion";
import { StatFigure } from "./StatFigure";

// Spy on the real `settle` (call-through) so the D-04 opt-in contract is provable:
// static default → settle NEVER runs; countUp → settle runs; reduced-motion still
// lands on the true formatMoney figure (the real guard renders final state).
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    settle: vi.fn((...args: Parameters<typeof actual.settle>) => actual.settle(...args)),
  };
});

// setup.ts's shared matchMedia stub ALWAYS returns matches:false, so a reduce=TRUE
// case needs a per-test override read at the helper's CALL time (settle.test.ts idiom).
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

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(settle).mockClear();
  await i18n.changeLanguage("en");
});

describe("StatFigure", () => {
  it("renders a static formatMoney figure and NEVER animates when countUp is omitted (D-04)", () => {
    renderWithProviders(<StatFigure label="Balance" value="1250000" currency="IRR" />);
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
    expect(vi.mocked(settle)).not.toHaveBeenCalled();
  });

  it("invokes settle only when countUp is true; the true figure stays the formatMoney string", () => {
    renderWithProviders(<StatFigure label="Balance" value="1250000" currency="IRR" countUp />);
    expect(vi.mocked(settle)).toHaveBeenCalledTimes(1);
    // At rest the DOM still carries the true Decimal figure (React renders it).
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
  });

  it("lands on the final formatMoney figure under reduced motion even with countUp", () => {
    stubReducedMotion(true);
    renderWithProviders(<StatFigure label="Balance" value="1250000" currency="IRR" countUp />);
    expect(vi.mocked(settle)).toHaveBeenCalled();
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
  });

  it("renders Persian digits in fa, <bdi>-wrapped", async () => {
    await i18n.changeLanguage("fa");
    renderWithProviders(<StatFigure label="موجودی" value="1250000" currency="IRR" />);
    const figure = screen.getByText(formatMoney("1250000", "IRR", "fa"));
    expect(figure).toBeInTheDocument();
    expect(figure.tagName.toLowerCase()).toBe("bdi");
  });

  it("colors an up delta with grow (gold-green)", () => {
    const theme = createAppTheme("ltr");
    renderWithProviders(
      <StatFigure
        label="Balance"
        value="1250000"
        currency="IRR"
        delta={{ value: "+12%", direction: "up" }}
      />,
    );
    expect(screen.getByText("+12%")).toHaveStyle({ color: theme.palette.grow.main });
  });

  it("colors a down delta with garnet (error.main)", () => {
    const theme = createAppTheme("ltr");
    renderWithProviders(
      <StatFigure
        label="Balance"
        value="1250000"
        currency="IRR"
        delta={{ value: "-5%", direction: "down" }}
      />,
    );
    expect(screen.getByText("-5%")).toHaveStyle({ color: theme.palette.error.main });
  });
});
