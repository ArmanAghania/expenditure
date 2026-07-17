import type React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Asset } from "../../lib/api/useAssets";
import { UpdateValuationDialog } from "./UpdateValuationDialog";

// The dialog appends a dated snapshot via useUpdateValuation (the nested
// /valuations/ POST) -- never edits a prior one. The mutation is mocked to
// capture the exact payload (value + prior-currency default + Gregorian-ISO date).
const h = vi.hoisted(() => ({
  updateValuation: vi.fn(),
}));

vi.mock("../../lib/api/useAssets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAssets")>();
  return {
    ...actual,
    useUpdateValuation: () => ({ mutateAsync: h.updateValuation, isPending: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 42,
    kind: "manual",
    subtype: "real_estate",
    name: "Apartment — Tehran",
    symbol: "",
    quantity: null,
    value: "1000000000",
    value_irr: "1000000000",
    cost_basis: null,
    cost_currency: "",
    gain: null,
    is_stale: false,
    last_successful_fetch_at: null,
    display_name: null,
    unit: null,
    resolved_name: null,
    valuations: [
      { id: 9, value: "1000000000", currency: "USD", as_of_date: "2026-05-01", note: "" },
    ],
    ...overrides,
  };
}

function renderDialog(over: Partial<React.ComponentProps<typeof UpdateValuationDialog>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onUpdated = vi.fn();
  const onError = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <UpdateValuationDialog
            open
            onClose={onClose}
            asset={makeAsset()}
            onUpdated={onUpdated}
            onError={onError}
            {...over}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onUpdated, onError, onClose };
}

describe("UpdateValuationDialog", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.updateValuation.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the primary disabled until a value is entered (date is prefilled)", async () => {
    const user = userEvent.setup();
    renderDialog();
    const submit = screen.getByRole("button", { name: /update valuation/i });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/value/i), "2000000000");
    await waitFor(() => expect(submit).toBeEnabled());
  });

  it("APPENDS a dated snapshot with the prior currency + a Gregorian-ISO date", async () => {
    const user = userEvent.setup();
    const { onUpdated } = renderDialog();

    await user.type(screen.getByLabelText(/value/i), "2000000000");
    await user.click(screen.getByRole("button", { name: /update valuation/i }));

    await waitFor(() => expect(h.updateValuation).toHaveBeenCalledTimes(1));
    const arg = h.updateValuation.mock.calls[0][0];
    expect(arg.id).toBe(42);
    // Append-only: the payload carries NO snapshot id to edit.
    expect(arg.payload).not.toHaveProperty("id");
    expect(arg.payload.value).toBe("2000000000");
    // Currency defaults to the prior valuation's currency (USD).
    expect(arg.payload.currency).toBe("USD");
    // Wire date is Gregorian ISO "YYYY-MM-DD".
    expect(arg.payload.as_of_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(onUpdated).toHaveBeenCalled();
  });

  it("reports an error and stays open when the append fails", async () => {
    const user = userEvent.setup();
    h.updateValuation.mockRejectedValueOnce(new Error("boom"));
    const { onUpdated, onError } = renderDialog();

    await user.type(screen.getByLabelText(/value/i), "2000000000");
    await user.click(screen.getByRole("button", { name: /update valuation/i }));

    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
