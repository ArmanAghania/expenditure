import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Routes, Route } from "react-router";
import i18n from "../../i18n";
import { useAuthStore } from "../../auth/authStore";
import { LoginPage } from "./LoginPage";

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/settings" element={<div>settings page</div>} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    document.cookie = "csrftoken=fake-csrf-token";
  });

  afterEach(() => {
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    vi.restoreAllMocks();
  });

  it("forces dir=ltr on email/password fields regardless of locale", () => {
    renderPage();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("dir", "ltr");
    expect(screen.getByLabelText(/password/i)).toHaveAttribute("dir", "ltr");
  });

  it("submits real credentials to allauth login, then the JWT bridge (with X-CSRFToken attached), then authenticates and navigates", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 200, data: {}, meta: { is_authenticated: true } }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ access: "fresh-access-token" }), { status: 200 }));

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "correct-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => expect(screen.getByText("settings page")).toBeInTheDocument());
    expect(useAuthStore.getState().status).toBe("authenticated");
    expect(useAuthStore.getState().accessToken).toBe("fresh-access-token");

    const loginCall = fetchMock.mock.calls.find(([url]) => String(url) === "/_allauth/browser/v1/auth/login");
    expect(loginCall).toBeDefined();
    expect(JSON.parse((loginCall![1] as RequestInit).body as string)).toEqual({
      email: "person@example.com",
      password: "correct-password",
    });

    // The bug this revision fixes: the JWT-bridge call MUST carry the same
    // X-CSRFToken header the login call did (apiFetch() never attaches this).
    const tokenCall = fetchMock.mock.calls.find(([url]) => String(url) === "/api/auth/token/");
    expect(tokenCall).toBeDefined();
    expect((tokenCall![1] as RequestInit).headers).toMatchObject({ "X-CSRFToken": "fake-csrf-token" });
  });

  it("shows the auth-failure copy on invalid credentials and does not navigate", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 401, data: {}, meta: { is_authenticated: false } }), { status: 401 }),
    );

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByText(/incorrect email or password/i)).toBeInTheDocument();
    expect(screen.queryByText("settings page")).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });
});
