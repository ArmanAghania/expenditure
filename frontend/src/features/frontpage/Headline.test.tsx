import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { formatMoney } from "../../lib/money/formatMoney";
import { settle } from "../../motion";
import { Headline, type HeadlineProps } from "./Headline";

// Spy on the real `settle` (call-through) so the "only count-up on the page" contract is provable:
// a real total with motion allowed → settle runs; reduced-motion still lands on the true figure.
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    settle: vi.fn((...args: Parameters<typeof actual.settle>) => actual.settle(...args)),
  };
});

// setup.ts's shared matchMedia stub ALWAYS returns matches:false; a reduce=TRUE case overrides it
// at the helper's CALL time (the settle.test.ts idiom the StatFigure suite also uses).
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
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>{ui}</LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const baseProps: HeadlineProps = {
  total: "1250000",
  defaultCurrency: "IRR",
  isStale: false,
  lastFetch: null,
  delta: null,
  contributors: [],
  reducedMotion: false,
};

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(settle).mockClear();
  await i18n.changeLanguage("en");
});

describe("Headline", () => {
  it("renders the ivory headline figure and runs the ONE count-up (settle) for a real total", () => {
    renderWithProviders(<Headline {...baseProps} />);
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
    expect(vi.mocked(settle)).toHaveBeenCalledTimes(1);
  });

  it("colors a NEGATIVE total garnet with the leading '-' (sign from the string)", () => {
    renderWithProviders(<Headline {...baseProps} total="-500000" />);
    const figure = screen.getByText(formatMoney("-500000", "IRR", "en"));
    expect(figure).toBeInTheDocument();
    // formatMoney renders the leading "-" itself; the figure is <bdi>-wrapped.
    expect(figure.textContent).toContain("-");
    expect(figure.tagName.toLowerCase()).toBe("bdi");
  });

  it("renders a neutral em-dash for a null total and never count-ups it (no crash)", () => {
    renderWithProviders(<Headline {...baseProps} total={null} />);
    // formatMoney(null) → the neutral em-dash placeholder.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    // No count-up on a null figure (em-dash never animates).
    expect(vi.mocked(settle)).not.toHaveBeenCalled();
  });

  it("chooses the positive lede and colors the up-mover grow for a positive delta", () => {
    renderWithProviders(
      <Headline
        {...baseProps}
        delta={{ amount: "300000", percent: "12.0", direction: "up" }}
      />,
    );
    // The positive lede copy interpolates the total/amount/percent.
    expect(
      screen.getByText(/up .* \(12\.0%\) this period/i),
    ).toBeInTheDocument();
    // The up-mover figure carries the grow token as an inline style (deterministic).
    const mover = screen.getByText(formatMoney("300000", "IRR", "en"));
    expect(mover.closest("div")).toHaveStyle({ color: "#C9D18A" });
  });

  it("renders null-guarded contributors, garnet for a negative contributor row", () => {
    renderWithProviders(
      <Headline
        {...baseProps}
        contributors={[
          { key: "accounts", amount: "800000" },
          { key: "chequesPayable", amount: "-200000" },
          { key: "gold", amount: null },
        ]}
      />,
    );
    // The null contributor is omitted; the two real rows render with their breakdown labels.
    expect(screen.getByText(/Accounts/)).toBeInTheDocument();
    const liability = screen.getByText(formatMoney("-200000", "IRR", "en"));
    expect(liability.closest("div")).toHaveStyle({ color: "#D06D63" });
    // The null-amount contributor produced no extra figure row.
    expect(screen.queryByText(formatMoney("0", "IRR", "en"))).not.toBeInTheDocument();
  });

  it("preserves the StalePriceBadge beside the figure when the total is stale", () => {
    renderWithProviders(
      <Headline {...baseProps} isStale lastFetch="2026-07-01T00:00:00Z" />,
    );
    // The reused badge renders its clock chip; the total itself is still shown (never blanked).
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
    expect(screen.getByTestId("ScheduleIcon")).toBeInTheDocument();
  });

  it("under reduced motion renders the final value and never animates the count-up", () => {
    stubReducedMotion(true);
    renderWithProviders(<Headline {...baseProps} reducedMotion />);
    // reducedMotion → countUp off entirely; the true formatMoney figure is present at rest.
    expect(vi.mocked(settle)).not.toHaveBeenCalled();
    expect(screen.getByText(formatMoney("1250000", "IRR", "en"))).toBeInTheDocument();
  });
});
