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
  resolveTicker: vi.fn(),
}));

vi.mock("../../lib/api/useAssets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAssets")>();
  return {
    ...actual,
    useCreateAsset: () => ({ mutateAsync: h.createAsset, isPending: false }),
    useUpdateAsset: () => ({ mutateAsync: h.updateAsset, isPending: false }),
    useResolveTicker: () => ({ mutateAsync: h.resolveTicker, status: "idle" }),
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

// Pick a kind from the grouped Select (Live-priced / Manual) -- the Phase-9
// promotion of the Phase-8 4-segment ToggleButtonGroup (UI-SPEC §2a).
async function selectKind(
  user: ReturnType<typeof userEvent.setup>,
  optionName: RegExp,
) {
  await user.click(screen.getByRole("combobox", { name: /asset type/i }));
  await user.click(await screen.findByRole("option", { name: optionName }));
}

describe("AddAssetDialog", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.createAsset.mockReset().mockResolvedValue({ id: 99 });
    h.updateAsset.mockReset().mockResolvedValue({ id: 1 });
    h.resolveTicker.mockReset();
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

    // Switch to a manual kind via the grouped Select -> the field set adapts.
    await selectKind(user, /real estate/i);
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

  it("creates a gold holding: curated instrument symbol + quantity + unit adornment", async () => {
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await selectKind(user, /^gold$/i);
    // The gold instrument Select defaults to 18k gold (a gram unit).
    expect(screen.getByRole("combobox", { name: /gold type/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/quantity/i), "12.5");
    // The quantity adornment is the instrument's UNIT (g), not a currency code.
    expect(screen.getByText("g")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add asset/i }));
    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "gold", symbol: "gold18k", quantity: "12.5" }),
      ),
    );
    expect(onSaved).toHaveBeenCalled();
  });

  it("creates a crypto holding and accepts an 8-dp amount (never clamped)", async () => {
    const user = userEvent.setup();
    renderDialog();

    await selectKind(user, /^crypto$/i);
    // The coin Select defaults to BTC; the quantity adornment is the coin symbol.
    await user.click(screen.getByRole("combobox", { name: /coin/i }));
    await user.click(await screen.findByRole("option", { name: /ethereum/i }));
    await user.type(screen.getByLabelText(/quantity/i), "0.12345678");

    await user.click(screen.getByRole("button", { name: /add asset/i }));
    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "crypto", symbol: "ETH", quantity: "0.12345678" }),
      ),
    );
  });

  it("blocks submit on a zero gold/crypto quantity", async () => {
    const user = userEvent.setup();
    renderDialog();

    await selectKind(user, /^crypto$/i);
    const submit = screen.getByRole("button", { name: /add asset/i });
    expect(submit).toBeDisabled(); // empty quantity
    await user.type(screen.getByLabelText(/quantity/i), "0");
    expect(submit).toBeDisabled(); // zero quantity
  });

  it("disables the grouped kind Select in edit mode", () => {
    renderDialog({ asset: makeAsset({}) });
    expect(screen.getByRole("combobox", { name: /asset type/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("resolves a بورس ticker, shows the company name, and posts the insCode", async () => {
    const user = userEvent.setup();
    h.resolveTicker.mockResolvedValue({
      ins_code: "35425587644337450",
      name: "Foolad Mobarakeh",
    });
    renderDialog();

    await selectKind(user, /stocks/i);
    await user.type(screen.getByLabelText(/ticker/i), "فولاد");
    // The resolved company name appears below the field once resolve-valid.
    expect(await screen.findByText("Foolad Mobarakeh")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/quantity/i), "150");
    const submit = screen.getByRole("button", { name: /add asset/i });
    await waitFor(() => expect(submit).toBeEnabled());

    await user.click(submit);
    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "tse",
          symbol: "35425587644337450", // the resolved insCode, NOT the raw ticker
          name: "فولاد", // the Persian ticker
          quantity: "150",
        }),
      ),
    );
  });

  it("shows not-found and keeps submit disabled on an unresolved ticker", async () => {
    const user = userEvent.setup();
    h.resolveTicker.mockRejectedValue(new Error("miss"));
    renderDialog();

    await selectKind(user, /stocks/i);
    await user.type(screen.getByLabelText(/ticker/i), "ناموجود");
    expect(await screen.findByText(/no stock found with this ticker/i)).toBeInTheDocument();

    // A valid quantity alone must NOT enable submit while the ticker is unresolved.
    await user.type(screen.getByLabelText(/quantity/i), "150");
    expect(screen.getByRole("button", { name: /add asset/i })).toBeDisabled();
    expect(h.createAsset).not.toHaveBeenCalled();
  });

  it("shows a checking state while the بورس resolve is in flight", async () => {
    const user = userEvent.setup();
    h.resolveTicker.mockReturnValue(new Promise(() => {})); // never settles
    renderDialog();

    await selectKind(user, /stocks/i);
    await user.type(screen.getByLabelText(/ticker/i), "فولاد");
    expect(await screen.findByText(/checking/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add asset/i })).toBeDisabled();
  });

  it("hides the value field when editing a manual asset (value is append-only)", () => {
    renderDialog({
      asset: makeAsset({ kind: "manual", subtype: "vehicle", symbol: "", name: "Car" }),
    });
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^value$/i)).not.toBeInTheDocument();
  });
});
