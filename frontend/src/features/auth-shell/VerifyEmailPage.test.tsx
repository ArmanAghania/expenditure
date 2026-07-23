import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Routes, Route } from "react-router";
import i18n from "../../i18n";
import { createAppTheme } from "../../theme";
import { VerifyEmailPage } from "./VerifyEmailPage";
import * as allauthClient from "../../lib/api/allauthClient";

const theme = createAppTheme("ltr");

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={["/verify-email/abc"]}>
          <Routes>
            <Route path="/verify-email/:key" element={<VerifyEmailPage />} />
            <Route path="/login" element={<div>login page</div>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nextProvider>,
  );
}

describe("VerifyEmailPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("POSTs the verify key on mount and shows a verifying spinner while pending", async () => {
    let resolve: ((v: { ok: boolean }) => void) | undefined;
    const verifyMock = vi
      .spyOn(allauthClient, "allauthVerifyEmail")
      .mockImplementation(
        () =>
          new Promise<{ ok: boolean }>((r) => {
            resolve = r;
          }),
      );

    renderPage();

    // The verifying spinner (aria-labelled auth:verifying) shows while pending.
    expect(screen.getByLabelText(/verifying your email/i)).toBeInTheDocument();
    // allauthVerifyEmail is called exactly once, with the :key route param.
    expect(verifyMock).toHaveBeenCalledTimes(1);
    expect(verifyMock).toHaveBeenCalledWith("abc");

    // Resolve so the effect settles and the spinner leaves.
    resolve!({ ok: true });
    await waitFor(() =>
      expect(screen.queryByLabelText(/verifying your email/i)).not.toBeInTheDocument(),
    );
  });

  it("renders the success state + a turq Log in link to /login when verification succeeds", async () => {
    vi.spyOn(allauthClient, "allauthVerifyEmail").mockResolvedValue({ ok: true });

    renderPage();

    expect(await screen.findByText(/your email is verified/i)).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: /log in/i });
    expect(cta).toHaveAttribute("href", "/login");
  });

  it("renders the failure state + a back-to-login affordance when verification fails", async () => {
    vi.spyOn(allauthClient, "allauthVerifyEmail").mockResolvedValue({ ok: false });

    renderPage();

    expect(await screen.findByText(/invalid or expired/i)).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: /log in/i });
    expect(cta).toHaveAttribute("href", "/login");
  });
});
