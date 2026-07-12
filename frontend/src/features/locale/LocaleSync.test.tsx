import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider, useLocale } from "./LocaleProvider";
import { LocaleSync } from "./LocaleSync";
import { useAuthStore } from "../../auth/authStore";

function Harness() {
  const { locale, setLocale } = useLocale();
  return (
    <>
      <span data-testid="locale">{locale}</span>
      <button onClick={() => setLocale("en")}>force-en</button>
      <LocaleSync />
    </>
  );
}

function renderHarness() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <Harness />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("LocaleSync (D-03)", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    localStorage.clear();
  });

  it("syncs the server's locale on first authenticated load, server wins over the client guess", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ locale: "fa", calendar_pref: "jalali", default_currency: "IRR" }),
        { status: 200 },
      ),
    );

    const { getByTestId } = renderHarness();

    await waitFor(() => {
      expect(getByTestId("locale").textContent).toBe("fa");
    });
    expect(document.documentElement.lang).toBe("fa");
  });

  it("does not call PATCH while unauthenticated", async () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 401 }));

    renderHarness();
    await act(async () => {});

    const patchCalls = fetchMock.mock.calls.filter(([, init]) => (init as RequestInit)?.method === "PATCH");
    expect(patchCalls).toHaveLength(0);
  });
});
