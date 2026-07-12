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

  it("opening the nav menu shows Accounts, Categories, Settings, and Sign out menu items", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const user = userEvent.setup();
    renderAppBar();
    await user.click(screen.getByLabelText(/open menu/i));
    expect(screen.getByRole("menuitem", { name: /accounts/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /categories/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /settings/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /sign out/i })).toBeInTheDocument();
  });
});
