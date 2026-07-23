import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../i18n";
import { createAppTheme } from "../theme";
import { NotFoundPage } from "./NotFoundPage";

const theme = createAppTheme("ltr");

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <NotFoundPage />
        </MemoryRouter>
      </ThemeProvider>
    </I18nextProvider>,
  );
}

describe("NotFoundPage", () => {
  it("renders the almanac 404 heading + body copy", () => {
    renderPage();
    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
    expect(screen.getByText(/doesn't exist or has moved/i)).toBeInTheDocument();
  });

  it("offers a Back to dashboard link resolving to /", () => {
    renderPage();
    const link = screen.getByRole("link", { name: /back to dashboard/i });
    expect(link).toHaveAttribute("href", "/");
  });
});
