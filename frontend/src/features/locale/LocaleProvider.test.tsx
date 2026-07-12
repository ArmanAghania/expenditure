import { describe, expect, it } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider, useLocale } from "./LocaleProvider";

function Probe() {
  const { locale, setLocale } = useLocale();
  return (
    <button onClick={() => setLocale(locale === "en" ? "fa" : "en")}>
      current: {locale}
    </button>
  );
}

describe("LocaleProvider", () => {
  it("syncs document.dir/lang with the locale state in one effect", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <Probe />
        </LocaleProvider>
      </I18nextProvider>,
    );

    expect(document.documentElement.dir).toBe("ltr");

    await act(async () => {
      await user.click(screen.getByRole("button"));
    });

    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("fa");
  });
});
