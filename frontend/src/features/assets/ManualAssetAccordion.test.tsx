import type React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Asset, ValuationSnapshot } from "../../lib/api/useAssets";
import { ManualAssetAccordion } from "./ManualAssetAccordion";

// The accordion's own logic runs for real: the neutral current value, the
// append-only read-only newest-first history with a "Current" chip, the
// stale-only-when-is_stale badge, and the Update-valuation action. Settings are
// mocked to a fixed en/gregorian/IRR context so dates + money format predictably.
vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();

function snap(overrides: Partial<ValuationSnapshot>): ValuationSnapshot {
  return {
    id: 1,
    value: "1000000000",
    currency: "IRR",
    as_of_date: "2026-05-01",
    note: "",
    ...overrides,
  };
}

function makeAsset(overrides: Partial<Asset>): Asset {
  return {
    id: 1,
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
    last_successful_fetch_at: twoHoursAgo,
    display_name: null,
    unit: null,
    resolved_name: null,
    valuations: [snap({})],
    ...overrides,
  };
}

function renderAccordion(
  asset: Asset,
  over: Partial<React.ComponentProps<typeof ManualAssetAccordion>> = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onEdit = vi.fn();
  const onUpdateValuation = vi.fn();
  const onDelete = vi.fn();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <ManualAssetAccordion
            asset={asset}
            onEdit={onEdit}
            onUpdateValuation={onUpdateValuation}
            onDelete={onDelete}
            {...over}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { ...view, onEdit, onUpdateValuation, onDelete };
}

describe("ManualAssetAccordion", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the kind badge, name, and a NEUTRAL current value", () => {
    renderAccordion(makeAsset({}));
    expect(screen.getByText("Real estate")).toBeInTheDocument();
    expect(screen.getByText("Apartment — Tehran")).toBeInTheDocument();
    expect(screen.getByText("IRR 1,000,000,000")).toBeInTheDocument();
  });

  it("expands to the append-only history NEWEST FIRST with a Current chip on the latest", async () => {
    const user = userEvent.setup();
    renderAccordion(
      makeAsset({
        // Deliberately out of order -> the component sorts newest-first.
        valuations: [
          snap({ id: 1, value: "500000000", as_of_date: "2026-03-01" }),
          snap({ id: 2, value: "1000000000", as_of_date: "2026-05-01" }),
        ],
      }),
    );

    await user.click(screen.getByText("Apartment — Tehran"));

    const rows = screen.getAllByRole("listitem");
    // The latest (2026-05-01) row is first and carries the "Current" chip.
    expect(within(rows[0]).getByText("2026/05/01")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Current")).toBeInTheDocument();
    // The older row is second and has NO Current chip.
    expect(within(rows[1]).getByText("2026/03/01")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Current")).not.toBeInTheDocument();
  });

  it("shows the StalePriceBadge only when is_stale is true", () => {
    const { unmount } = renderAccordion(makeAsset({ is_stale: true }));
    expect(screen.getByText(/rate from 2 hours ago/i)).toBeInTheDocument();
    unmount();

    renderAccordion(makeAsset({ is_stale: false }));
    expect(screen.queryByText(/rate from/i)).not.toBeInTheDocument();
  });

  it("keeps the history rows READ-ONLY (no per-snapshot edit/delete)", async () => {
    const user = userEvent.setup();
    renderAccordion(
      makeAsset({
        valuations: [snap({ id: 1 }), snap({ id: 2, as_of_date: "2026-03-01" })],
      }),
    );
    await user.click(screen.getByText("Apartment — Tehran"));
    // Only the single summary Edit/Delete exist -- no per-row affordances.
    expect(screen.getAllByRole("button", { name: /^edit$/i })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^delete$/i })).toHaveLength(1);
  });

  it("renders the empty line when there are no snapshots", async () => {
    const user = userEvent.setup();
    renderAccordion(makeAsset({ valuations: [] }));
    // Details mount on expand (unmountOnExit) -- expand to reach the empty line.
    await user.click(screen.getByText("Apartment — Tehran"));
    expect(screen.getByText(/no valuations recorded yet/i)).toBeInTheDocument();
  });

  it("fires the Update-valuation handler with the asset", async () => {
    const user = userEvent.setup();
    const asset = makeAsset({ id: 42 });
    const { onUpdateValuation } = renderAccordion(asset);
    // Exact name -- the AccordionSummary root is itself a button whose a11y name
    // concatenates the nested labels, so match only the inner action button.
    await user.click(screen.getByRole("button", { name: /^update valuation$/i }));
    expect(onUpdateValuation).toHaveBeenCalledWith(asset);
  });
});
