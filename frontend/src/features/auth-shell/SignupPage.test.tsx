import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../../i18n";
import { SignupPage } from "./SignupPage";

describe("SignupPage", () => {
  it("forces dir=ltr on email/password fields regardless of locale", () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter><SignupPage /></MemoryRouter>
      </I18nextProvider>,
    );
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("dir", "ltr");
    expect(screen.getByLabelText(/password/i)).toHaveAttribute("dir", "ltr");
  });
});
