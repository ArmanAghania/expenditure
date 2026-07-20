import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { PullQuote } from "./PullQuote";

function renderWithProviders(ui: ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>{ui}</LocaleProvider>
    </I18nextProvider>,
  );
}

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("PullQuote", () => {
  it("renders NOTHING when the insight is null (D-03 -- omitted, never decoration)", () => {
    const { container } = renderWithProviders(<PullQuote insight={null} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("pull-quote")).not.toBeInTheDocument();
  });

  it("renders the serif-italic quote and maps the month index → its Jalali month name", () => {
    // index 4 → Mordad (heaviest-spend insight); the quote interpolates the localized name.
    renderWithProviders(
      <PullQuote insight={{ key: "pullQuote.heaviestSpend", values: { month: 4 } }} />,
    );
    const quote = screen.getByTestId("pull-quote");
    expect(quote).toHaveTextContent("Mordad was your heaviest spending month.");
    // Serif-italic editorial treatment.
    expect(quote).toHaveStyle({ fontStyle: "italic" });
  });

  it("renders a genuine period-move insight quote", () => {
    renderWithProviders(
      <PullQuote insight={{ key: "pullQuote.periodMove", values: { amount: "300000" } }} />,
    );
    expect(screen.getByTestId("pull-quote")).toHaveTextContent(
      "Your net worth moved 300000 this period.",
    );
  });
});
