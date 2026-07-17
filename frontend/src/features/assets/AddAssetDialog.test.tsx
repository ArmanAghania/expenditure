import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Asset } from "../../lib/api/useAssets";
import { AddAssetDialog } from "./AddAssetDialog";

const h = vi.hoisted(() => ({
  createAsset: vi.fn(),
  updateAsset: vi.fn(),
}));

vi.mock("../../lib/api/useAssets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAssets")>();
  return {
    ...actual,
    useCreateAsset: () => ({ mutateAsync: h.createAsset, isPending: false }),
    useUpdateAsset: () => ({ mutateAsync: h.updateAsset, isPending: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function makeAsset(overrides: Partial<Asset>): Asset {
  return {
    id: 1,
    kind: "currency",
    subtype: "",
    name: "US Dollar",
    symbol: "USD",
    quantity: "5000",
    value: "4500000000",
    value_irr: "4500000000",
    cost_basis: null,
    cost_currency: "",
    gain: null,
    is_stale: false,
    last_successful_fetch_at: null,
    display_name: null,
    unit: null,
    resolved_name: null,
    ...overrides,
  };
}

function renderDialog(props: Partial<React.ComponentProps<typeof AddAssetDialog>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSaved = vi.fn();
  const onError = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AddAssetDialog
            open
            onClose={onClose}
            asset={null}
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

describe("AddAssetDialog", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.createAsset.mockReset().mockResolvedValue({ id: 99 });
    h.updateAsset.mockReset().mockResolvedValue({ id: 1 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a currency holding from symbol + quantity", async () => {
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.type(screen.getByLabelText(/quantity/i), "5000");
    await user.click(screen.getByRole("button", { name: /add asset/i }));

    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "currency", symbol: "USD", quantity: "5000" }),
      ),
    );
    expect(onSaved).toHaveBeenCalled();
  });

  it("blocks submit on an empty or zero quantity", async () => {
    const user = userEvent.setup();
    renderDialog();

    const submit = screen.getByRole("button", { name: /add asset/i });
    expect(submit).toBeDisabled(); // empty quantity

    await user.type(screen.getByLabelText(/quantity/i), "0");
    expect(submit).toBeDisabled(); // zero quantity
  });

  it("creates a manual asset with a Gregorian-ISO as-of date", async () => {
    const user = userEvent.setup();
    renderDialog();

    // Switch to a manual kind -> the field set adapts.
    await user.click(screen.getByRole("button", { name: /real estate/i }));
    await user.type(screen.getByLabelText(/name/i), "Apartment — Tehran");
    await user.type(screen.getByLabelText(/value/i), "9000000000");

    await user.click(screen.getByRole("button", { name: /add asset/i }));

    await waitFor(() => expect(h.createAsset).toHaveBeenCalled());
    const payload = h.createAsset.mock.calls[0][0];
    expect(payload).toMatchObject({
      kind: "manual",
      subtype: "real_estate",
      name: "Apartment — Tehran",
      initial_value: "9000000000",
      initial_currency: "IRR",
    });
    // The as-of date wire is Gregorian ISO (YYYY-MM-DD), never a Jalali string.
    expect(payload.initial_as_of_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("disables the kind toggle in edit mode", () => {
    renderDialog({ asset: makeAsset({}) });
    expect(screen.getByRole("button", { name: /real estate/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^currency$/i })).toBeDisabled();
  });

  it("hides the value field when editing a manual asset (value is append-only)", () => {
    renderDialog({
      asset: makeAsset({ kind: "manual", subtype: "vehicle", symbol: "", name: "Car" }),
    });
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^value$/i)).not.toBeInTheDocument();
  });
});
