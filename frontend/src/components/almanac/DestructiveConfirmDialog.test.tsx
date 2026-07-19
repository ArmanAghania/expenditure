import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { createAppTheme } from "../../theme";
import { DestructiveConfirmDialog } from "./DestructiveConfirmDialog";

// Presentational shell — no i18n / query / network surface. Wrap in the almanac
// ThemeProvider only so the real D-14-01 Button treatment resolves (garnet contained
// confirm), never a mutation. Copy arrives via props; consuming screens supply i18n.
function renderDialog(ui: ReactNode) {
  return render(<ThemeProvider theme={createAppTheme("ltr")}>{ui}</ThemeProvider>);
}

const baseProps = {
  open: true,
  title: "Delete transaction?",
  body: "This can't be undone.",
  confirmLabel: "Delete",
  cancelLabel: "Cancel",
  onConfirm: vi.fn(),
  onClose: vi.fn(),
};

describe("DestructiveConfirmDialog", () => {
  it("renders the title, body, and both labels from props when open", () => {
    renderDialog(<DestructiveConfirmDialog {...baseProps} />);
    expect(screen.getByText("Delete transaction?")).toBeInTheDocument();
    expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("renders nothing while closed", () => {
    renderDialog(<DestructiveConfirmDialog {...baseProps} open={false} />);
    expect(screen.queryByText("Delete transaction?")).not.toBeInTheDocument();
  });

  it("gives the confirm button the garnet contained-error treatment", () => {
    renderDialog(<DestructiveConfirmDialog {...baseProps} />);
    const confirm = screen.getByRole("button", { name: "Delete" });
    // This MUI version emits the contained + colorError classes separately.
    expect(confirm.className).toMatch(/MuiButton-contained/);
    expect(confirm.className).toMatch(/MuiButton-colorError/);
  });

  it("calls onConfirm when the garnet button is clicked", async () => {
    const onConfirm = vi.fn();
    renderDialog(<DestructiveConfirmDialog {...baseProps} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("calls onClose when cancel is clicked", async () => {
    const onClose = vi.fn();
    renderDialog(<DestructiveConfirmDialog {...baseProps} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("disables both buttons while busy", () => {
    renderDialog(<DestructiveConfirmDialog {...baseProps} busy />);
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
