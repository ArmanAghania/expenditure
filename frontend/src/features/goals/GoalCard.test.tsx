import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enGoals from "../../i18n/locales/en/goals.json";
import faGoals from "../../i18n/locales/fa/goals.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Goal } from "../../lib/api/useGoals";
import { GoalCard } from "./GoalCard";

// The goals namespace is registered by the app's i18n wiring plan; the component
// tests self-register the bundle so they run independently of that wiring.
i18n.addResourceBundle("en", "goals", enGoals, true, true);
i18n.addResourceBundle("fa", "goals", faGoals, true, true);

// GoalCard reads default_currency + calendar_pref from user settings; mock it so
// the card renders without a live query. locale itself comes from useLocale (driven
// by the active i18n language below), not from this mock.
vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "fa", calendar_pref: "jalali", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 1,
    name: "House deposit",
    target: "1000000000",
    currency: "IRR",
    deadline: "2026-09-01",
    accounts: [1, 2],
    assets: [3],
    progress: {
      current: "1200000000",
      target: "1000000000",
      progress_pct: "120", // over-funded -> the bar clamps at 100 but the label is honest
      is_stale: false,
      last_successful_fetch_at: null,
    },
    ...overrides,
  };
}

function renderCard(goal: Goal) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <GoalCard goal={goal} onEdit={vi.fn()} onDelete={vi.fn()} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("GoalCard", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });
  afterEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
  });

  it("renders formatMoney figures in Persian digits and clamps the bar at 100% while the label shows the honest >100% raw %", async () => {
    await i18n.changeLanguage("fa");
    renderCard(makeGoal());

    // The bar FILL clamps at 100 (visual), even though the goal is over-funded.
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");

    // The LABEL shows the HONEST raw percentage (Persian digits): «۱۲۰%».
    expect(screen.getByText(/۱۲۰%/)).toBeInTheDocument();

    // Money figures render via formatMoney -> Persian digits + the ریال label
    // (NEVER a Number() coercion). A stale badge is absent (is_stale false), so the
    // single ریال-bearing node is the "{{current}} / {{target}}" figures line.
    expect(screen.getByText(/ریال/)).toBeInTheDocument();
  });

  it("clamps the bar at 100% in English too, with an honest 120% label", async () => {
    await i18n.changeLanguage("en");
    renderCard(makeGoal());

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText(/120%/)).toBeInTheDocument();
    // formatMoney English figures for the IRR total.
    expect(screen.getByText(/IRR 1,200,000,000/)).toBeInTheDocument();
  });

  it("does not clamp a below-target goal and shows its true sub-100% progress", async () => {
    await i18n.changeLanguage("en");
    renderCard(
      makeGoal({
        progress: {
          current: "400000000",
          target: "1000000000",
          progress_pct: "40",
          is_stale: false,
          last_successful_fetch_at: null,
        },
      }),
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText(/40%/)).toBeInTheDocument();
  });
});
