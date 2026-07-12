import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { SettingsPage } from "./SettingsPage";
import { useAuthStore } from "../../auth/authStore";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <SettingsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("SettingsPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ locale: "en", calendar_pref: "jalali", default_currency: "IRR" }),
        { status: 200 },
      ),
    );
  });

  it("renders exactly 4 currency options", async () => {
    renderPage();
    const user = userEvent.setup();
    await waitFor(() => screen.getByRole("combobox"));
    await user.click(screen.getByRole("combobox"));
    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(4);
  });

  it("disables Save until the form is dirty", async () => {
    renderPage();
    await waitFor(() => screen.getByRole("button", { name: /save changes/i }));
    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
  });
});
