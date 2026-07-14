import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../i18n";
import { LocaleProvider } from "../features/locale/LocaleProvider";
import { useAuthStore } from "../auth/authStore";
import { AppBar } from "./AppBar";

function renderAppBar() {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>
        <MemoryRouter><AppBar /></MemoryRouter>
      </LocaleProvider>
    </I18nextProvider>,
  );
}

describe("AppBar", () => {
  it("shows only the language toggle when unauthenticated", () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    renderAppBar();
    expect(screen.getByRole("button", { name: "EN" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/open menu/i)).not.toBeInTheDocument();
  });

  it("shows the hamburger nav menu icon when authenticated", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    expect(screen.getByLabelText(/open menu/i)).toBeInTheDocument();
  });

  it("opening the nav menu shows all six items in the UI-SPEC §1 contract order", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const user = userEvent.setup();
    renderAppBar();
    await user.click(screen.getByLabelText(/open menu/i));
    const items = screen.getAllByRole("menuitem").map((el) => el.textContent);
    expect(items).toEqual([
      "Transactions",
      "Accounts",
      "Categories",
      "Income sources",
      "Settings",
      "Sign out",
    ]);
  });
});
