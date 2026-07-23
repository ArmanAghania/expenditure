import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material/styles";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Routes, Route } from "react-router";
import i18n from "../../i18n";
import { createAppTheme } from "../../theme";
import { SignupPage } from "./SignupPage";

const theme = createAppTheme("ltr");

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={["/signup"]}>
          <Routes>
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/login" element={<div>login page</div>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nextProvider>,
  );
}

describe("SignupPage", () => {
  beforeEach(() => {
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

  it("submits real credentials to allauth signup and navigates to /login once the account is created", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 401, data: {}, meta: { is_authenticated: false } }), { status: 401 }),
    );

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "new@example.com");
    await user.type(screen.getByLabelText(/password/i), "s3cure-signup-pw-1");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => expect(screen.getByText("login page")).toBeInTheDocument());

    const signupCall = fetchMock.mock.calls.find(([url]) => String(url) === "/_allauth/browser/v1/auth/signup");
    expect(signupCall).toBeDefined();
    expect(JSON.parse((signupCall![1] as RequestInit).body as string)).toEqual({
      email: "new@example.com",
      password: "s3cure-signup-pw-1",
    });
  });

  it("WR-01 regression: shows a distinct signupError message (not the generic network error) when signup is rejected", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 400, errors: [{ code: "email_taken" }] }), { status: 400 }),
    );

    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText(/email/i), "taken@example.com");
    await user.type(screen.getByLabelText(/password/i), "s3cure-signup-pw-1");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't create your account. Please check your details and try again.");
    expect(alert).not.toHaveTextContent("Something went wrong. Please try again.");
  });
});
