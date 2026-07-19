import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import { Button } from "@mui/material";
import i18n from "../../i18n";
import { LocaleProvider } from "../../features/locale/LocaleProvider";
import { draw } from "../../motion";
import { Masthead } from "./Masthead";

// Spy on the real `draw` (call-through) so we can prove it sweeps the rule on mount
// with the logical direction; the guard still renders the rule at full scale.
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    draw: vi.fn((...args: Parameters<typeof actual.draw>) => actual.draw(...args)),
  };
});

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

function renderWithProviders(ui: ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>{ui}</LocaleProvider>
    </I18nextProvider>,
  );
}

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(draw).mockClear();
  await i18n.changeLanguage("en");
});

describe("Masthead", () => {
  it("renders the serif title plus the eyebrow and dateline", () => {
    renderWithProviders(
      <Masthead title="Net worth" eyebrow="Spring" dateline="1404" />,
    );
    expect(screen.getByText("Net worth")).toBeInTheDocument();
    expect(screen.getByText("Spring")).toBeInTheDocument();
    expect(screen.getByText("1404")).toBeInTheDocument();
  });

  it("renders a gold rule element and sweeps it via draw() from the logical start on mount", () => {
    const { container } = renderWithProviders(<Masthead title="Net worth" />);
    expect(container.querySelector(".masthead-rule")).not.toBeNull();
    expect(vi.mocked(draw)).toHaveBeenCalledWith(
      ".masthead-rule",
      expect.objectContaining({ direction: "ltr" }),
    );
  });

  it("keeps the rule present at full scale under reduced motion (no animation needed)", () => {
    stubReducedMotion(true);
    const { container } = renderWithProviders(<Masthead title="Net worth" />);
    expect(container.querySelector(".masthead-rule")).not.toBeNull();
    expect(vi.mocked(draw)).toHaveBeenCalled();
  });

  it("renders an action slot at the logical end", () => {
    renderWithProviders(
      <Masthead title="Net worth" action={<Button>Add</Button>} />,
    );
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });
});
