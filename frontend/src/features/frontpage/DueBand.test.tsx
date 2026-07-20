import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { createAppTheme } from "../../theme";
import { formatMoney } from "../../lib/money/formatMoney";
import type { Upcoming, UpcomingRow } from "../../lib/api/useUpcoming";
import { DueBand } from "./DueBand";

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const CHEQUE: UpcomingRow = {
  type: "cheque",
  kind: "received",
  id: 1,
  name: "Ali",
  amount: "500000",
  currency: "IRR",
  due_date: "2026-07-01",
  status: "pending",
};

const EMPTY: Upcoming = { expected: {}, overdue: [], upcoming: [] };

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("DueBand", () => {
  it("renders an overdue obligation as a garnet Stamp callout", () => {
    const theme = createAppTheme("ltr");
    const upcoming: Upcoming = { expected: {}, overdue: [CHEQUE], upcoming: [] };
    const { container } = renderWithProviders(<DueBand upcoming={upcoming} isError={false} />);

    // The only Chip on the page (expected strip empty) is the garnet Stamp callout.
    const stamp = container.querySelector(".MuiChip-root");
    expect(stamp).not.toBeNull();
    expect(stamp).toHaveStyle({ color: theme.palette.error.main });
    expect(screen.getByText("From Ali")).toBeInTheDocument();
    expect(screen.getByText(formatMoney("500000", "IRR", "en"))).toBeInTheDocument();
  });

  it("preserves the non-destructive mark-cashed quick action on a pending cheque row", () => {
    const upcoming: Upcoming = { expected: {}, overdue: [], upcoming: [CHEQUE] };
    renderWithProviders(<DueBand upcoming={upcoming} isError={false} />);
    // The re-skinned row keeps the shared MarkCashedPaidDialog launcher (status transition, NOT a delete).
    expect(screen.getByRole("button", { name: "Mark cashed" })).toBeInTheDocument();
  });

  it("shows the 'all caught up' empty state when nothing is overdue or upcoming", () => {
    renderWithProviders(<DueBand upcoming={EMPTY} isError={false} />);
    expect(screen.getByTestId("due-empty")).toBeInTheDocument();
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
  });

  it("renders the neutral per-currency Expected strip figure (never blended, never green)", () => {
    const upcoming: Upcoming = {
      expected: { IRR: { incoming: "100000", outgoing: "0" } },
      overdue: [],
      upcoming: [],
    };
    renderWithProviders(<DueBand upcoming={upcoming} isError={false} />);
    const figure = screen.getByTestId("expected-figure");
    expect(figure).toHaveTextContent(formatMoney("100000", "IRR", "en"));
  });

  it("surfaces the shared error idiom when the upcoming query errors", () => {
    renderWithProviders(<DueBand upcoming={undefined} isError />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("due-empty")).not.toBeInTheDocument();
  });
});
