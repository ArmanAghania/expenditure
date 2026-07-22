import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../../features/locale/LocaleProvider";
import { createAppTheme } from "../../theme";
import { formatMoney } from "../../lib/money/formatMoney";
import { stagger } from "../../motion";
import { LedgerTable, type LedgerColumn, type LedgerEntry } from "./LedgerTable";

// Spy on the real `stagger` (call-through) so the row-reveal contract is provable:
// on mount stagger runs against ".ledger-row"; under reduced-motion the guard still
// snaps every row to its final (visible) state and every row stays in the DOM.
vi.mock("../../motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../motion")>();
  return {
    ...actual,
    stagger: vi.fn((...args: Parameters<typeof actual.stagger>) => actual.stagger(...args)),
  };
});

// setup.ts's shared matchMedia stub ALWAYS returns matches:false, so a reduce=TRUE
// case needs a per-test override read at the helper's CALL time (settle.test.ts idiom).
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

const COLUMNS: LedgerColumn[] = [
  { label: "Account" },
  { label: "Balance", align: "end" },
];

const ROWS: LedgerEntry[] = [
  { label: "Cash", figure: "1250000", currency: "IRR" },
  { label: "Bank", figure: "9800000", currency: "IRR" },
];

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(stagger).mockClear();
  await i18n.changeLanguage("en");
});

describe("LedgerTable", () => {
  it("renders each row's figure right-aligned (logical end) via formatMoney", () => {
    renderWithProviders(<LedgerTable columns={COLUMNS} rows={ROWS} />);
    const figure = screen.getByText(formatMoney("1250000", "IRR", "en"));
    // The bdi sits inside the .figure Typography, which is logical-end aligned.
    expect(figure.closest(".figure")).toHaveStyle({ textAlign: "end" });
  });

  it("renders the columns as microLabel headers", () => {
    renderWithProviders(<LedgerTable columns={COLUMNS} rows={ROWS} />);
    expect(screen.getByText("Account")).toBeInTheDocument();
    expect(screen.getByText("Balance")).toBeInTheDocument();
  });

  it("renders a gold border-top total row when totalRow is supplied", () => {
    const theme = createAppTheme("ltr");
    const { container } = renderWithProviders(
      <LedgerTable
        columns={COLUMNS}
        rows={ROWS}
        totalRow={{ label: "Total", figure: "11050000", currency: "IRR" }}
      />,
    );
    expect(screen.getByText("Total")).toBeInTheDocument();
    const totalRow = container.querySelector(".ledger-total-row");
    expect(totalRow).not.toBeNull();
    expect(totalRow).toHaveStyle({ borderTopColor: theme.palette.gold.main });
  });

  it("renders a distinct empty state (heading + body) when there are no rows", () => {
    renderWithProviders(
      <LedgerTable
        columns={COLUMNS}
        rows={[]}
        emptyHeading="No entries yet"
        emptyBody="Entries you record will appear here."
      />,
    );
    expect(screen.getByText("No entries yet")).toBeInTheDocument();
    expect(screen.getByText("Entries you record will appear here.")).toBeInTheDocument();
  });

  it("renders a spinner with an aria-label while loading", () => {
    renderWithProviders(
      <LedgerTable columns={COLUMNS} rows={[]} loading loadingLabel="Loading…" />,
    );
    expect(screen.getByLabelText("Loading…")).toBeInTheDocument();
  });

  it("renders Persian digits in fa, <bdi>-wrapped", async () => {
    await i18n.changeLanguage("fa");
    renderWithProviders(<LedgerTable columns={COLUMNS} rows={ROWS} />);
    const figure = screen.getByText(formatMoney("1250000", "IRR", "fa"));
    expect(figure).toBeInTheDocument();
    expect(figure.tagName.toLowerCase()).toBe("bdi");
  });

  it("reveals rows via stagger('.ledger-row') on mount", () => {
    renderWithProviders(<LedgerTable columns={COLUMNS} rows={ROWS} />);
    expect(vi.mocked(stagger)).toHaveBeenCalledWith(".ledger-row");
  });

  it("keeps every row visible statically under reduced motion", () => {
    stubReducedMotion(true);
    const { container } = renderWithProviders(<LedgerTable columns={COLUMNS} rows={ROWS} />);
    // stagger's reduced-motion guard snaps rows to their final (visible) state — every
    // row stays in the DOM; none is dropped because motion is disabled.
    expect(vi.mocked(stagger)).toHaveBeenCalledWith(".ledger-row");
    expect(container.querySelectorAll(".ledger-row")).toHaveLength(ROWS.length);
    expect(screen.getByText("Cash")).toBeInTheDocument();
    expect(screen.getByText("Bank")).toBeInTheDocument();
  });

  it("renders no .figure cell for a figure-absent row but keeps the label (D-01)", () => {
    const { container } = renderWithProviders(
      <LedgerTable columns={COLUMNS} rows={[{ label: "Groceries" }]} />,
    );
    // A name-only row renders no money cell at all — never formatMoney(""), never an em-dash.
    expect(container.querySelector(".figure")).toBeNull();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });

  it("renders a logical-end actions slot node at the row end (D-01)", () => {
    renderWithProviders(
      <LedgerTable
        columns={COLUMNS}
        rows={[{ label: "Groceries", actions: <button>Edit</button> }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("renders a logical-start meta node beside the label (D-01)", () => {
    renderWithProviders(
      <LedgerTable columns={COLUMNS} rows={[{ label: "Groceries", meta: <span>expense</span> }]} />,
    );
    expect(screen.getByText("expense")).toBeInTheDocument();
  });

  it("renders an inline mini-bar only when showMiniBars is enabled and the row opts in", () => {
    const theme = createAppTheme("ltr");
    const barRows: LedgerEntry[] = [
      { label: "Cash", figure: "1250000", currency: "IRR", miniBar: { fraction: 0.5, tone: "turq" } },
    ];
    const { container, rerender } = renderWithProviders(
      <LedgerTable columns={COLUMNS} rows={barRows} />,
    );
    // No mini-bar without the table-level opt-in.
    expect(container.querySelector(".ledger-minibar")).toBeNull();

    rerender(
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <LedgerTable columns={COLUMNS} rows={barRows} showMiniBars />
        </LocaleProvider>
      </I18nextProvider>,
    );
    const bar = container.querySelector(".ledger-minibar");
    expect(bar).not.toBeNull();
    // turq tone → the spend series color (geometry only, never on the money figure).
    expect(bar).toHaveStyle({ backgroundColor: theme.palette.turq.main });
  });
});
