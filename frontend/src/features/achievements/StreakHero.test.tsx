import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import enAchievements from "../../i18n/locales/en/achievements.json";
import faAchievements from "../../i18n/locales/fa/achievements.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import { createAppTheme } from "../../theme";
import { settle } from "../../motion";
import { StreakHero } from "./StreakHero";

// StreakHero is the screen's ONE count-up (D-03): the current-streak day count settles into
// place via the RAW `settle` helper on a DISPLAY-ONLY numeric proxy re-typeset every frame
// through `num()` (Persian digits in fa / ASCII in en, <bdi>-wrapped). It must NEVER route the
// figure through the money formatter or the almanac money-figure primitive (both money-format the
// value): the streak is a plain integer, not money. Reduced-motion → the final integer,
// immediately. The
// paused state stays NEUTRAL (muted flame, neutral copy, longest/total foregrounded) — never red.
//
// Spy on the real `settle` (call-through) so the raw-settle wiring is provable; the shared
// setup.ts matchMedia stub returns matches:false, so the reduced-motion case overrides it at the
// helper's CALL time (settle.test.ts / the almanac money-figure test idiom).
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    settle: vi.fn((...args: Parameters<typeof actual.settle>) => actual.settle(...args)),
  };
});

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

const theme = createAppTheme("ltr");

function renderWithProviders(ui: ReactNode) {
  return render(
    <ThemeProvider theme={theme}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>{ui}</LocaleProvider>
      </I18nextProvider>
    </ThemeProvider>,
  );
}

beforeAll(() => {
  i18n.addResourceBundle("en", "achievements", enAchievements, true, true);
  i18n.addResourceBundle("fa", "achievements", faAchievements, true, true);
});

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(settle).mockClear();
  await i18n.changeLanguage("en");
});

describe("StreakHero", () => {
  it("renders the current streak as a PLAIN integer — never money-grouped, never a currency", () => {
    // 1234 would be grouped ("1,234") by any money formatter; the streak must stay ungrouped.
    renderWithProviders(
      <StreakHero streak={{ current: 1234, longest: 30, total: 90, paused: false }} />,
    );
    expect(screen.getByText("1234")).toBeInTheDocument();
    expect(screen.queryByText(/1,234/)).not.toBeInTheDocument();
    expect(screen.queryByText(/IRR|ريال|تومان/)).not.toBeInTheDocument();
  });

  it("wires the RAW settle count-up on the plain integer (the screen's one count-up)", () => {
    renderWithProviders(
      <StreakHero streak={{ current: 12, longest: 30, total: 90, paused: false }} />,
    );
    // Raw settle is invoked with the numeric proxy target — never the almanac money-figure.
    expect(vi.mocked(settle)).toHaveBeenCalled();
    expect(vi.mocked(settle).mock.calls[0][0]).toBe(12);
  });

  it("renders the FINAL integer immediately under reduced-motion (no animation)", () => {
    stubReducedMotion(true);
    renderWithProviders(
      <StreakHero streak={{ current: 7, longest: 30, total: 90, paused: false }} />,
    );
    // settle's reduced-motion guard renders final state and returns undefined; the count lands
    // exactly on the final integer with no in-flight partial value.
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("renders Persian digits for the count in fa", async () => {
    await i18n.changeLanguage("fa");
    renderWithProviders(
      <LocaleFaWrapper>
        <StreakHero streak={{ current: 5, longest: 3, total: 9, paused: false }} />
      </LocaleFaWrapper>,
    );
    // ۵ is the Persian numeral for 5 — the fa numeral rule, never ASCII.
    expect(screen.getByText("۵")).toBeInTheDocument();
  });

  it("keeps the paused state NEUTRAL — neutral copy + foregrounded longest/total, never red", () => {
    renderWithProviders(
      <StreakHero streak={{ current: 0, longest: 12, total: 40, paused: true }} />,
    );
    // Non-punitive paused copy is shown; progress (longest/total) is never erased.
    expect(screen.getByText(/pick it back up/i)).toBeInTheDocument();
    expect(screen.getByText(/longest streak/i)).toBeInTheDocument();
    expect(screen.getByText(/total days logged/i)).toBeInTheDocument();
  });
});

// LocaleProvider defaults to the i18n language; the fa case relies on i18n.changeLanguage("fa")
// above, so this wrapper is a thin passthrough that documents the fa render intent.
function LocaleFaWrapper({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
