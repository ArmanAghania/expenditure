import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material/styles";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Routes, Route } from "react-router";
import i18n from "../../i18n";
import { createAppTheme } from "../../theme";
import { useAuthStore } from "../../auth/authStore";
import { LoginPage } from "./LoginPage";
import * as allauthClient from "../../lib/api/allauthClient";

const theme = createAppTheme("ltr");

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/settings" element={<div>settings page</div>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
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
    vi.spyOn(allauthClient, "allauthLogin").mockResolvedValue({ ok: false, reason: "invalid-credentials" });

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    const errorAlert = await screen.findByText(/incorrect email or password/i);
    expect(errorAlert).toBeInTheDocument();
    // It's the garnet error alert, NOT the warning unverified alert.
    expect(errorAlert.closest(".MuiAlert-root")).toHaveClass("MuiAlert-colorError");
    expect(screen.queryByText(/isn't verified yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText("settings page")).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("shows the generic error copy on a network failure and does not navigate", async () => {
    vi.spyOn(allauthClient, "allauthLogin").mockResolvedValue({ ok: false, reason: "network" });

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "some-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(screen.queryByText("settings page")).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("shows a warning Alert + inline Resend on unverified-email and stays on the page", async () => {
    vi.spyOn(allauthClient, "allauthLogin").mockResolvedValue({ ok: false, reason: "unverified-email" });

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "correct-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    const warningBody = await screen.findByText(/isn't verified yet/i);
    expect(warningBody).toBeInTheDocument();
    expect(warningBody.closest(".MuiAlert-root")).toHaveClass("MuiAlert-colorWarning");
    // Inline Resend action present.
    expect(screen.getByRole("button", { name: /resend verification email/i })).toBeInTheDocument();
    // User stays; no wrong-creds garnet error alongside.
    expect(screen.queryByText(/incorrect email or password/i)).not.toBeInTheDocument();
    expect(screen.queryByText("settings page")).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("resend re-calls allauthLogin with the same credentials, toasts success, and disables the button in flight", async () => {
    let resolveResend: ((v: allauthClient.LoginResult) => void) | undefined;
    const loginMock = vi
      .spyOn(allauthClient, "allauthLogin")
      .mockResolvedValueOnce({ ok: false, reason: "unverified-email" })
      .mockImplementationOnce(
        () =>
          new Promise<allauthClient.LoginResult>((resolve) => {
            resolveResend = resolve;
          }),
      );

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "correct-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    const resendButton = await screen.findByRole("button", { name: /resend verification email/i });
    await user.click(resendButton);

    // Resend re-called allauthLogin with the SAME credentials.
    expect(loginMock).toHaveBeenCalledTimes(2);
    expect(loginMock).toHaveBeenLastCalledWith("person@example.com", "correct-password");
    // Disabled while in flight.
    await waitFor(() => expect(resendButton).toBeDisabled());

    // Resolve the resend -> success toast + button re-enabled.
    resolveResend!({ ok: false, reason: "unverified-email" });
    expect(await screen.findByText(/verification email sent/i)).toBeInTheDocument();
    await waitFor(() => expect(resendButton).not.toBeDisabled());
  });

  it("preserves the happy path: a successful login after an unverified attempt still runs the JWT bridge + navigate", async () => {
    vi.spyOn(allauthClient, "allauthLogin")
      .mockResolvedValueOnce({ ok: false, reason: "unverified-email" })
      .mockResolvedValueOnce({ ok: true });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ access: "fresh-access-token" }), { status: 200 }),
    );

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "person@example.com");
    await user.type(screen.getByLabelText(/password/i), "correct-password");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    // First attempt -> unverified warning.
    await screen.findByText(/isn't verified yet/i);

    // Second submit succeeds -> JWT bridge + navigate.
    await user.click(screen.getByRole("button", { name: /log in/i }));
    await waitFor(() => expect(screen.getByText("settings page")).toBeInTheDocument());
    expect(useAuthStore.getState().status).toBe("authenticated");
    expect(useAuthStore.getState().accessToken).toBe("fresh-access-token");
  });
});
