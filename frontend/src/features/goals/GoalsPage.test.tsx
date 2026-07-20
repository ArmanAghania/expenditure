import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enGoals from "../../i18n/locales/en/goals.json";
import faGoals from "../../i18n/locales/fa/goals.json";
import enCheques from "../../i18n/locales/en/cheques.json";
import enTransactions from "../../i18n/locales/en/transactions.json";
import enCommon from "../../i18n/locales/en/common.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import { formatMoney } from "../../lib/money/formatMoney";
import type { Goal } from "../../lib/api/useGoals";
import { GoalsPage } from "./GoalsPage";

// Self-register the bundles the page + its GoalCards read so the test runs independently
// of the app's i18n wiring (mirrors GoalCard.test).
i18n.addResourceBundle("en", "goals", enGoals, true, true);
i18n.addResourceBundle("fa", "goals", faGoals, true, true);
i18n.addResourceBundle("en", "cheques", enCheques, true, true);
i18n.addResourceBundle("en", "transactions", enTransactions, true, true);
i18n.addResourceBundle("en", "common", enCommon, true, true);

// The page owns the goal hooks; hoisted stubs feed them so the delete/Undo flow and the
// aggregate hero run for real against mocked data.
const h = vi.hoisted(() => ({
  goals: [] as Goal[],
  isLoading: false,
  isError: false,
  deleteMut: vi.fn(),
  createMut: vi.fn(),
}));

vi.mock("../../lib/api/useGoals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useGoals")>();
  return {
    ...actual,
    useGoalsQuery: () => ({ data: h.goals, isLoading: h.isLoading, isError: h.isError }),
    useDeleteGoal: () => ({ mutateAsync: h.deleteMut }),
    useCreateGoal: () => ({ mutateAsync: h.createMut }),
    useUpdateGoal: () => ({ mutateAsync: vi.fn() }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

// AddEditGoalDialog is mounted (open=false); stub its account/asset feeds so it renders inert.
vi.mock("../../lib/api/useAccounts", () => ({ useAccountsQuery: () => ({ data: [] }) }));
vi.mock("../../lib/api/useAssets", () => ({ useAssetsQuery: () => ({ data: [] }) }));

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
      current: "400000000",
      target: "1000000000",
      progress_pct: "40",
      is_stale: false,
      last_successful_fetch_at: null,
    },
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <GoalsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("GoalsPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    h.goals = [
      makeGoal({ id: 1, progress: { current: "400000000", target: "1000000000", progress_pct: "40", is_stale: false, last_successful_fetch_at: null } }),
      makeGoal({ id: 2, name: "Car", progress: { current: "600000000", target: "800000000", progress_pct: "75", is_stale: false, last_successful_fetch_at: null } }),
    ];
    h.isLoading = false;
    h.isError = false;
    h.deleteMut = vi.fn().mockResolvedValue({});
    h.createMut = vi.fn().mockResolvedValue({});
  });

  afterEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
  });

  it("renders exactly one aggregate money hero summing current across goals (decimal-exact)", () => {
    renderPage();
    // 400,000,000 + 600,000,000 = 1,000,000,000, re-typeset via formatMoney (never Number()).
    expect(screen.getByText(formatMoney("1000000000", "IRR", "en"))).toBeInTheDocument();
  });

  it("deletes reversibly with NO confirm dialog, then Undo re-creates from the captured goal", async () => {
    renderPage();
    // Delete is immediate -- no confirmation dialog gate (reversible by design).
    const deleteButtons = screen.getAllByLabelText("Delete");
    fireEvent.click(deleteButtons[0]);
    await waitFor(() => expect(h.deleteMut).toHaveBeenCalledWith(1));

    // The Undo action surfaces, then re-creates the goal from its captured fields.
    const undo = await screen.findByRole("button", { name: "Undo" });
    fireEvent.click(undo);
    await waitFor(() =>
      expect(h.createMut).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "House deposit",
          target: "1000000000",
          currency: "IRR",
          deadline: "2026-09-01",
          accounts: [1, 2],
          assets: [3],
        }),
      ),
    );
  });

  it("renders the identical aggregate hero final value under reduced motion", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      query.includes("reduce")
        ? ({
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as unknown as MediaQueryList)
        : original.call(window, query)) as typeof window.matchMedia;
    try {
      renderPage();
      expect(screen.getByText(formatMoney("1000000000", "IRR", "en"))).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});
