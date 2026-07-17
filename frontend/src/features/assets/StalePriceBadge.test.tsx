import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { StalePriceBadge } from "./StalePriceBadge";

// Harness mirroring NotificationBell.test: I18nextProvider + QueryClientProvider
// (retry-disabled) + LocaleProvider. UserSettings is stubbed via a fetch spy so
// the calendar_pref is deterministic without a live backend.
function stubSettings(calendar: "jalali" | "gregorian" = "gregorian", locale = "en") {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/users/me/settings/")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ locale, calendar_pref: calendar, default_currency: "IRR" }),
          { status: 200 },
        ),
      );
    }
    return Promise.resolve(new Response("{}", { status: 200 }));
  });
}

function renderBadge(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>{ui}</LocaleProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();
const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("StalePriceBadge", () => {
  it("renders nothing when isStale is false", () => {
    stubSettings();
    const { container } = renderBadge(
      <StalePriceBadge lastSuccessfulFetchAt={twoHoursAgo} isStale={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a Chip with the clock glyph and 'Rate from …' text when stale", () => {
    stubSettings();
    renderBadge(<StalePriceBadge lastSuccessfulFetchAt={twoHoursAgo} isStale />);
    expect(screen.getByText("Rate from 2 hours ago")).toBeInTheDocument();
    // MUI icons expose a data-testid of "<Name>Icon".
    expect(document.querySelector('[data-testid="ScheduleIcon"]')).not.toBeNull();
  });

  it("is neutral -- carries no error/warning color class", () => {
    stubSettings();
    const { container } = renderBadge(
      <StalePriceBadge lastSuccessfulFetchAt={twoHoursAgo} isStale />,
    );
    const chip = container.querySelector(".MuiChip-root");
    expect(chip).not.toBeNull();
    expect(chip?.className).not.toMatch(/colorError|colorWarning/);
  });

  it("carries the absolute 'Last updated {{date}}' text in aria-label", () => {
    stubSettings();
    renderBadge(<StalePriceBadge lastSuccessfulFetchAt={threeDaysAgo} isStale />);
    const labelled = screen.getByLabelText(/^Last updated /);
    expect(labelled).toBeInTheDocument();
  });

  it("does not crash on a never-fetched source (null lastSuccessfulFetchAt)", () => {
    stubSettings();
    const { container } = renderBadge(
      <StalePriceBadge lastSuccessfulFetchAt={null} isStale />,
    );
    // Still renders the neutral chip -- degraded, not broken (ASSET-06).
    expect(container.querySelector(".MuiChip-root")).not.toBeNull();
  });
});
