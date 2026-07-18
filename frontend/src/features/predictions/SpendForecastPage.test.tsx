import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enPredictions from "../../i18n/locales/en/predictions.json";
import faPredictions from "../../i18n/locales/fa/predictions.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { SpendForecastRow } from "../../lib/api/useSpendForecast";
import { SpendForecastPage } from "./SpendForecastPage";

// The page's four distinct states (loading / error / empty / populated) run for real
// against a mocked useSpendForecastQuery. Empty = an empty array (no snapshot yet) ->
// the explicit empty state, never a crash (Pitfall 6). The predictions namespace is
// registered by the wiring plan (11-08); the test seeds it here so the real copy renders.
const h = vi.hoisted(() => ({
  data: undefined as SpendForecastRow[] | undefined,
  isLoading: false,
  isError: false,
}));

vi.mock("../../lib/api/useSpendForecast", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useSpendForecast")>();
  return {
    ...actual,
    useSpendForecastQuery: () => ({ data: h.data, isLoading: h.isLoading, isError: h.isError }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

beforeAll(() => {
  i18n.addResourceBundle("en", "predictions", enPredictions, true, true);
  i18n.addResourceBundle("fa", "predictions", faPredictions, true, true);
});

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <SpendForecastPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("SpendForecastPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.data = undefined;
    h.isLoading = false;
    h.isError = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the loading state", () => {
    h.isLoading = true;
    renderPage();
    expect(screen.getByLabelText(/loading your spend forecast/i)).toBeInTheDocument();
  });

  it("renders the error state", () => {
    h.isError = true;
    renderPage();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });

  it("renders the empty state when no snapshot exists for the period (empty array)", () => {
    h.data = [];
    renderPage();
    expect(screen.getByText(/no forecast yet/i)).toBeInTheDocument();
  });

  it("renders the predicted-vs-actual card when populated", () => {
    h.data = [
      { category: 1, category_name: "Groceries", predicted: "100", actual: "150", delta: "50" },
    ];
    renderPage();
    // The card title + the colored over-budget delta prove the card composed in.
    expect(screen.getByText(/predicted vs\. actual/i)).toBeInTheDocument();
    expect(screen.getByText(/\+IRR 50 over/)).toBeInTheDocument();
  });
});
