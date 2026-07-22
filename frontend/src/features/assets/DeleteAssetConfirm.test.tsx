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
import { DeleteAssetConfirm } from "./DeleteAssetConfirm";

// A GARNET destructive confirm gate (no reversal), migrated onto the shared
// DestructiveConfirmDialog (D-03). The delete hook is mocked so the confirm/dismiss
// branches run without a network call.
const h = vi.hoisted(() => ({
  deleteAsset: vi.fn(),
}));

vi.mock("../../lib/api/useAssets", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAssets")>();
  return {
    ...actual,
    useDeleteAsset: () => ({ mutateAsync: h.deleteAsset, isPending: false }),
  };
});

function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 7,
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
    valuations: [],
    ...overrides,
  };
}

function renderConfirm(over: Partial<React.ComponentProps<typeof DeleteAssetConfirm>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onDeleted = vi.fn();
  const onError = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <DeleteAssetConfirm
            open
            onClose={onClose}
            asset={makeAsset()}
            onDeleted={onDeleted}
            onError={onError}
            {...over}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onDeleted, onError, onClose };
}

describe("DeleteAssetConfirm", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.deleteAsset.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("deletes the asset and fires onDeleted on confirm", async () => {
    const user = userEvent.setup();
    const { onDeleted } = renderConfirm({ asset: makeAsset({ id: 7 }) });
    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    await waitFor(() => expect(h.deleteAsset).toHaveBeenCalledWith(7));
    expect(onDeleted).toHaveBeenCalled();
  });

  it("uses the GARNET Destructive (error) confirm button (D-03 migration)", () => {
    renderConfirm();
    const confirm = screen.getByRole("button", { name: /^delete$/i });
    expect(confirm.className).toMatch(/error/i);
  });

  it("dismisses via Keep WITHOUT deleting", async () => {
    const user = userEvent.setup();
    const { onClose } = renderConfirm();
    await user.click(screen.getByRole("button", { name: /keep/i }));
    expect(onClose).toHaveBeenCalled();
    expect(h.deleteAsset).not.toHaveBeenCalled();
  });

  it("offers NO reversal control", () => {
    renderConfirm();
    expect(screen.queryByRole("button", { name: /undo/i })).not.toBeInTheDocument();
  });
});
