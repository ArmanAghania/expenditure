import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "./LocaleProvider";
import { LanguageToggle } from "./LanguageToggle";

describe("LanguageToggle", () => {
  it("switches the active language when the فا button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <LanguageToggle />
        </LocaleProvider>
      </I18nextProvider>,
    );

    const faButton = screen.getByRole("button", { name: "فا" });
    await user.click(faButton);

    expect(faButton).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.lang).toBe("fa");
  });
});
