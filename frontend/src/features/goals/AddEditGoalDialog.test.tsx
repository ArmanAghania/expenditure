import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enGoals from "../../i18n/locales/en/goals.json";
import faGoals from "../../i18n/locales/fa/goals.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Asset } from "../../lib/api/useAssets";
import type { Goal } from "../../lib/api/useGoals";
import { AddEditGoalDialog } from "./AddEditGoalDialog";

i18n.addResourceBundle("en", "goals", enGoals, true, true);
i18n.addResourceBundle("fa", "goals", faGoals, true, true);

const h = vi.hoisted(() => ({
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
}));

vi.mock("../../lib/api/useGoals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useGoals")>();
  return {
    ...actual,
    useCreateGoal: () => ({ mutateAsync: h.createGoal, isPending: false }),
    useUpdateGoal: () => ({ mutateAsync: h.updateGoal, isPending: false }),
  };
});

const account: Account = {
  id: 1,
  name: "Checking",
  currency: "IRR",
  opening_balance: "0",
  current_balance: "0",
  is_archived: false,
  owner: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const asset: Asset = {
  id: 3,
  kind: "gold",
  subtype: "",
  name: "Gold Bar",
  symbol: "gold18k",
  quantity: "10",
  value: "500000000",
  value_irr: "500000000",
  cost_basis: null,
  cost_currency: "",
  gain: null,
  is_stale: false,
  last_successful_fetch_at: null,
  display_name: "18k gold",
  unit: "gram",
  resolved_name: null,
};

vi.mock("../../lib/api/useAccounts", () => ({
  useAccountsQuery: () => ({ data: [account], isLoading: false, isError: false }),
}));

vi.mock("../../lib/api/useAssets", () => ({
  useAssetsQuery: () => ({ data: [asset], isLoading: false, isError: false }),
}));

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 7,
    name: "House deposit",
    target: "1000000000",
    currency: "IRR",
    deadline: "2026-09-01",
    accounts: [1],
    assets: [3],
    progress: {
      current: "500000000",
      target: "1000000000",
      progress_pct: "50",
      is_stale: false,
      last_successful_fetch_at: null,
    },
    ...overrides,
  };
}

function renderDialog(props: Partial<React.ComponentProps<typeof AddEditGoalDialog>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSaved = vi.fn();
  const onError = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AddEditGoalDialog
            open
            onClose={onClose}
            goal={null}
            onSaved={onSaved}
            onError={onError}
            {...props}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onSaved, onError, onClose };
}

describe("AddEditGoalDialog", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    h.createGoal.mockReset().mockResolvedValue({ id: 99 });
    h.updateGoal.mockReset().mockResolvedValue({ id: 7 });
  });

  afterEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
  });

  it("blocks submit until target > 0, a link, and a deadline are all valid", async () => {
    const user = userEvent.setup();
    renderDialog();

    const submit = screen.getByRole("button", { name: /add goal/i });
    expect(submit).toBeDisabled(); // nothing filled

    await user.type(screen.getByLabelText(/name/i), "House deposit");
    expect(submit).toBeDisabled(); // name alone

    // A zero target must NOT satisfy the > 0 rule.
    await user.type(screen.getByLabelText(/target amount/i), "0");
    expect(submit).toBeDisabled();

    // A valid target + a linked account still isn't enough without a deadline.
    await user.clear(screen.getByLabelText(/target amount/i));
    await user.type(screen.getByLabelText(/target amount/i), "5000000000");
    await user.click(screen.getByRole("combobox", { name: /linked accounts & assets/i }));
    await user.click(await screen.findByRole("option", { name: /checking/i }));
    await user.keyboard("{Escape}");
    expect(submit).toBeDisabled(); // deadline still missing

    expect(h.createGoal).not.toHaveBeenCalled();
  });

  it("groups accounts and assets in the linked multi-select", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("combobox", { name: /linked accounts & assets/i }));
    // Both a linked account and a linked asset appear as selectable options.
    expect(await screen.findByRole("option", { name: /checking/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /gold bar/i })).toBeInTheDocument();
  });

  it("edit mode is dirty-gated and submits the account/asset PKs split into their arrays", async () => {
    const user = userEvent.setup();
    renderDialog({ goal: makeGoal() });

    const save = screen.getByRole("button", { name: /save changes/i });
    expect(save).toBeDisabled(); // pre-filled but not yet dirty

    // A single edit makes it dirty while all fields remain valid -> enabled.
    await user.type(screen.getByLabelText(/name/i), "!");
    await waitFor(() => expect(save).toBeEnabled());

    await user.click(save);
    await waitFor(() => expect(h.updateGoal).toHaveBeenCalled());
    expect(h.updateGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        name: "House deposit!",
        target: "1000000000",
        currency: "IRR",
        deadline: "2026-09-01", // Gregorian ISO wire (dateObjectToApi)
        accounts: [1],
        assets: [3],
      }),
    );
  });
});
