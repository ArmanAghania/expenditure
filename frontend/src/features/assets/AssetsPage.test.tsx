import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Asset, AssetFilters } from "../../lib/api/useAssets";
import { AssetsPage } from "./AssetsPage";

// The page's own logic -- the filter, the four distinct states, the currency
// rows (neutral value + quantity + derived rate + StalePriceBadge + cost-gated
// gain/loss + reversible Undo delete) -- runs for real against mocked hooks. The
// dialog is stubbed so we assert the page OPENS it without wiring its internals.
const h = vi.hoisted(() => ({
  assets: [] as Asset[],
  isLoading: false,
  isError: false,
  lastFilters: undefined as AssetFilters | undefined,
  deleteAsset: vi.fn(),
  createAsset: vi.fn(),
  addProps: null as Record<string, unknown> | null,
}));

vi.mock("../../lib/api/useAssets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAssets")>();
  return {
    ...actual,
    useAssetsQuery: (filters: AssetFilters = {}) => {
      h.lastFilters = filters;
      return { data: h.assets, isLoading: h.isLoading, isError: h.isError };
    },
    useDeleteAsset: () => ({ mutateAsync: h.deleteAsset, isPending: false }),
    useCreateAsset: () => ({ mutateAsync: h.createAsset, isPending: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("./AddAssetDialog", async () => {
  const { createElement } = await import("react");
  return {
    AddAssetDialog: (props: { open: boolean }) => {
      h.addProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "add-asset-dialog" }) : null;
    },
  };
});

const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();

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
    last_successful_fetch_at: twoHoursAgo,
    display_name: null,
    unit: null,
    resolved_name: null,
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AssetsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("AssetsPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.assets = [];
    h.isLoading = false;
    h.isError = false;
    h.lastFilters = undefined;
    h.addProps = null;
    h.deleteAsset.mockReset().mockResolvedValue(undefined);
    h.createAsset.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a distinct loading state with an aria-label", () => {
    h.isLoading = true;
    renderPage();
    expect(screen.getByLabelText(/loading assets/i)).toBeInTheDocument();
  });

  it("renders a distinct error state", () => {
    h.isError = true;
    renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent(/something went wrong/i);
  });

  it("renders the two empty states with DISTINCT copy", async () => {
    const user = userEvent.setup();
    // No assets at all (filter = All).
    renderPage();
    expect(screen.getByText(/no assets yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/no assets match this filter/i)).not.toBeInTheDocument();

    // Narrowing the filter with an empty result -> the DISTINCT filtered copy.
    await user.click(screen.getByRole("button", { name: /^manual$/i }));
    expect(screen.getByText(/no assets match this filter/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear filter/i })).toBeInTheDocument();
    expect(screen.queryByText(/no assets yet/i)).not.toBeInTheDocument();
  });

  it("renders a currency row with a NEUTRAL value, quantity, and derived rate", () => {
    h.assets = [makeAsset({})];
    renderPage();
    expect(screen.getByText("IRR 4,500,000,000")).toBeInTheDocument(); // value
    expect(screen.getByText(/\$5,000\.00 held/)).toBeInTheDocument(); // quantity
    expect(screen.getByText(/\$1\.00 = IRR 900,000/)).toBeInTheDocument(); // rate
  });

  it("shows the StalePriceBadge only when is_stale is true", () => {
    h.assets = [makeAsset({ is_stale: true })];
    const { unmount } = renderPage();
    expect(screen.getByText(/rate from 2 hours ago/i)).toBeInTheDocument();
    unmount();

    h.assets = [makeAsset({ is_stale: false })];
    renderPage();
    expect(screen.queryByText(/rate from/i)).not.toBeInTheDocument();
  });

  it("shows gain/loss ONLY when gain is present, with direction glyphs", () => {
    // No cost basis -> no gain figure at all.
    h.assets = [makeAsset({ gain: null })];
    const { unmount } = renderPage();
    expect(document.querySelector('[data-testid="TrendingUpIcon"]')).toBeNull();
    expect(document.querySelector('[data-testid="TrendingDownIcon"]')).toBeNull();
    unmount();

    // A gain -> green up delta with the amount + percentage.
    h.assets = [
      makeAsset({ gain: "500000000", cost_basis: "4000000000", cost_currency: "IRR" }),
    ];
    const { unmount: unmount2 } = renderPage();
    expect(document.querySelector('[data-testid="TrendingUpIcon"]')).not.toBeNull();
    expect(screen.getByText(/\+IRR 500,000,000 \(12\.5%\)/)).toBeInTheDocument();
    unmount2();

    // A loss -> red down delta.
    h.assets = [
      makeAsset({
        gain: "-400000000",
        value_irr: "3600000000",
        value: "3600000000",
        cost_basis: "4000000000",
        cost_currency: "IRR",
      }),
    ];
    renderPage();
    expect(document.querySelector('[data-testid="TrendingDownIcon"]')).not.toBeNull();
    expect(screen.getByText(/−IRR 400,000,000 \(10\.0%\)/)).toBeInTheDocument();
  });

  it("deletes a currency holding and offers a reversible Undo", async () => {
    const user = userEvent.setup();
    h.assets = [makeAsset({ id: 7 })];
    renderPage();

    await user.click(screen.getByRole("button", { name: /delete/i }));
    await waitFor(() => expect(h.deleteAsset).toHaveBeenCalledWith(7));
    expect(await screen.findByText(/asset deleted/i)).toBeInTheDocument();

    const undo = screen.getByRole("button", { name: /undo/i });
    await user.click(undo);
    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "currency", symbol: "USD", quantity: "5000" }),
      ),
    );
  });

  it("narrows the query when the kind filter changes", async () => {
    const user = userEvent.setup();
    renderPage();
    // Default = All -> no kind filter.
    expect(h.lastFilters).toEqual({});

    await user.click(screen.getByRole("button", { name: /^currency$/i }));
    await waitFor(() => expect(h.lastFilters).toEqual({ kind: "currency" }));
  });

  // --- Phase-9 live-priced kinds (gold / crypto / tse) -------------------

  it("renders a gold holding as a currency-style row with a client-side i18n label", () => {
    // A DISTINCT server display_name proves the label comes from the localized
    // instrument.* key, not the English fallback verbatim.
    h.assets = [
      makeAsset({
        kind: "gold",
        symbol: "gold18k",
        unit: "gram",
        display_name: "SERVER_GOLD_FALLBACK",
        value: "70000000",
        value_irr: "70000000",
      }),
    ];
    renderPage();
    // Localized instrument label (en "18k gold (per gram)"), not the fallback.
    expect(screen.getByText("18k gold (per gram)")).toBeInTheDocument();
    expect(screen.queryByText("SERVER_GOLD_FALLBACK")).not.toBeInTheDocument();
    // Neutral Gold badge + formatMoney value in default_currency. "Gold" appears
    // twice once a gold row is present: the filter segment AND the row's kind badge.
    expect(screen.getAllByText(/^Gold$/)).toHaveLength(2);
    expect(screen.getByText("IRR 70,000,000")).toBeInTheDocument();
  });

  it("renders a crypto holding with a localized coin label and stale badge only when stale", () => {
    h.assets = [
      makeAsset({
        kind: "crypto",
        symbol: "BTC",
        unit: "BTC",
        display_name: "SERVER_BTC_FALLBACK",
        is_stale: true,
      }),
    ];
    const { unmount } = renderPage();
    // Localized coin label (en "Bitcoin"), not the server fallback.
    expect(screen.getByText("Bitcoin")).toBeInTheDocument();
    expect(screen.queryByText("SERVER_BTC_FALLBACK")).not.toBeInTheDocument();
    expect(screen.getByText(/rate from 2 hours ago/i)).toBeInTheDocument();
    unmount();

    h.assets = [makeAsset({ kind: "crypto", symbol: "BTC", unit: "BTC", is_stale: false })];
    renderPage();
    expect(screen.queryByText(/rate from/i)).not.toBeInTheDocument();
  });

  it("renders a tse holding using the server-supplied company name", () => {
    h.assets = [
      makeAsset({
        kind: "tse",
        symbol: "35700344742885862",
        unit: "share",
        name: "",
        display_name: "فولاد مبارکه",
        resolved_name: "فولاد مبارکه",
      }),
    ];
    renderPage();
    expect(screen.getByText("فولاد مبارکه")).toBeInTheDocument();
    // The neutral Stocks (بورس) kind badge -- appears alongside the filter segment.
    expect(screen.getAllByText(/^Stocks$/)).toHaveLength(2);
  });

  it("exposes gold/crypto/tse filter segments and narrows the query", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("button", { name: /^gold$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^crypto$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^stocks$/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^gold$/i }));
    await waitFor(() => expect(h.lastFilters).toEqual({ kind: "gold" }));
    await user.click(screen.getByRole("button", { name: /^crypto$/i }));
    await waitFor(() => expect(h.lastFilters).toEqual({ kind: "crypto" }));
    await user.click(screen.getByRole("button", { name: /^stocks$/i }));
    await waitFor(() => expect(h.lastFilters).toEqual({ kind: "tse" }));
  });

  it("offers a reversible Undo delete for a gold row too", async () => {
    const user = userEvent.setup();
    h.assets = [
      makeAsset({ id: 9, kind: "gold", symbol: "coin_emami", unit: "coin", quantity: "2" }),
    ];
    renderPage();

    await user.click(screen.getByRole("button", { name: /delete/i }));
    await waitFor(() => expect(h.deleteAsset).toHaveBeenCalledWith(9));
    const undo = screen.getByRole("button", { name: /undo/i });
    await user.click(undo);
    await waitFor(() =>
      expect(h.createAsset).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "gold", symbol: "coin_emami", quantity: "2" }),
      ),
    );
  });

  it("renders the quantity as a plain decimal + unit (NOT formatMoney) while the value uses formatMoney", () => {
    // A crypto coin amount with 8 dp: plainDecimal trims trailing zeros to
    // "0.5 BTC" -- formatMoney would instead round to a currency's places / add a
    // currency prefix. The default_currency VALUE still goes through formatMoney.
    h.assets = [
      makeAsset({
        kind: "crypto",
        symbol: "BTC",
        unit: "BTC",
        quantity: "0.50000000",
        value: "45000000000",
        value_irr: "45000000000",
      }),
    ];
    const { unmount } = renderPage();
    // Plain-decimal quantity + unit (no currency prefix, not truncated to 2dp).
    expect(screen.getByText("0.5 BTC")).toBeInTheDocument();
    expect(screen.queryByText(/BTC 0/)).not.toBeInTheDocument();
    // The value figure still uses formatMoney in the default currency.
    expect(screen.getByText("IRR 45,000,000,000")).toBeInTheDocument();
    unmount();

    // Gold grams + tse shares render their own plain-decimal unit tokens.
    h.assets = [makeAsset({ kind: "gold", symbol: "gold18k", unit: "gram", quantity: "12.5" })];
    const { unmount: u2 } = renderPage();
    expect(screen.getByText("12.5 g")).toBeInTheDocument();
    u2();

    h.assets = [
      makeAsset({ kind: "tse", symbol: "35700344742885862", unit: "share", quantity: "150" }),
    ];
    renderPage();
    expect(screen.getByText("150 shares")).toBeInTheDocument();
  });

  it("opens the Add-asset dialog from the CTA", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByTestId("add-asset-dialog")).not.toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: /add asset/i })[0]);
    expect(await screen.findByTestId("add-asset-dialog")).toBeInTheDocument();
  });
});
