import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { ExportButton } from "./ExportButton";

// The button's own logic -- the in-flight disabled + "Preparing..." state, the success Snackbar on
// resolve, and the error Snackbar on reject -- runs for real against a mocked downloadExport whose
// resolution we control with a deferred promise so the loading state is observable.
const h = vi.hoisted(() => ({
  downloadExport: vi.fn(() => Promise.resolve()),
}));

vi.mock("../../lib/api/useNetWorth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useNetWorth")>();
  return {
    ...actual,
    downloadExport: () => h.downloadExport(),
  };
});

function renderButton() {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>
        <ExportButton />
      </LocaleProvider>
    </I18nextProvider>,
  );
}

describe("ExportButton", () => {
  beforeEach(() => {
    h.downloadExport = vi.fn(() => Promise.resolve());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the disabled 'Preparing...' loading state while the export is in flight", async () => {
    // A deferred promise so the button stays in its pending state until we resolve it.
    let resolveExport: () => void = () => {};
    h.downloadExport = vi.fn(
      () => new Promise<void>((resolve) => { resolveExport = resolve; }),
    );
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("button", { name: /export data/i }));

    const button = screen.getByRole("button", { name: /preparing/i });
    expect(button).toBeDisabled();

    resolveExport();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /export data/i })).toBeEnabled(),
    );
  });

  it("surfaces a success Snackbar when the export resolves", async () => {
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("button", { name: /export data/i }));

    expect(await screen.findByText(/your data has been downloaded/i)).toBeInTheDocument();
    expect(h.downloadExport).toHaveBeenCalledTimes(1);
  });

  it("surfaces an error Snackbar when the export rejects", async () => {
    h.downloadExport = vi.fn(() => Promise.reject(new Error("export failed")));
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("button", { name: /export data/i }));

    expect(await screen.findByText(/couldn't export your data/i)).toBeInTheDocument();
  });
});
