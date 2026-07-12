import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "./LocaleProvider";
import { LanguageToggle } from "./LanguageToggle";

describe("LanguageToggle", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    localStorage.clear();
  });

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

  it("WR-03 regression: group aria-label describes the control itself, not a fixed target language, even after switching", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <LanguageToggle />
        </LocaleProvider>
      </I18nextProvider>,
    );

    const group = screen.getByRole("group");
    expect(group).toHaveAttribute("aria-label", "Language");

    const faButton = screen.getByRole("button", { name: "فا" });
    await user.click(faButton);

    // The group label must stay a neutral description of the control (now
    // localized to Persian, since it tracks the active i18n language), never
    // a stale "Switch to English" action string left over from one state.
    expect(group).toHaveAttribute("aria-label", "زبان");
    expect(group).not.toHaveAttribute("aria-label", "Switch to English");
  });
});
