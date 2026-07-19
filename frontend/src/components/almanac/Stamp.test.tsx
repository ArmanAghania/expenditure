import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { createAppTheme } from "../../theme";
import { Stamp } from "./Stamp";

const theme = createAppTheme("ltr");

// Presentational only — no i18n / locale surface (label arrives via props). The almanac
// ThemeProvider resolves the garnet/grow/leaf tokens the tone mapping reads.
function renderStamp(ui: ReactNode) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

function chipRoot(container: HTMLElement) {
  return container.querySelector(".MuiChip-root") as HTMLElement;
}

describe("Stamp", () => {
  it("renders the label from props and carries it on aria-label", () => {
    const { container } = renderStamp(<Stamp label="OVERDUE" tone="overdue" />);
    expect(screen.getByText("OVERDUE")).toBeInTheDocument();
    expect(chipRoot(container).getAttribute("aria-label")).toBe("OVERDUE");
  });

  it("tints due/overdue/bounced tones garnet (error.main)", () => {
    for (const tone of ["due", "overdue", "bounced"] as const) {
      const { container } = renderStamp(<Stamp label="X" tone={tone} />);
      expect(chipRoot(container)).toHaveStyle({ color: theme.palette.error.main });
    }
  });

  it("tints the paid tone grow and the neutral tone muted", () => {
    const paid = renderStamp(<Stamp label="PAID" tone="paid" />);
    expect(chipRoot(paid.container)).toHaveStyle({ color: theme.palette.grow.main });
    const neutral = renderStamp(<Stamp label="—" tone="neutral" />);
    expect(chipRoot(neutral.container)).toHaveStyle({ color: theme.palette.text.secondary });
  });

  it("rotates the stamp ELEMENT itself (inline transform, default -4deg)", () => {
    const { container } = renderStamp(<Stamp label="DUE" tone="due" />);
    expect(chipRoot(container)).toHaveStyle({ transform: "rotate(-4deg)" });
  });

  it("honors a custom rotate angle on the element", () => {
    const { container } = renderStamp(<Stamp label="DUE" tone="due" rotate={6} />);
    expect(chipRoot(container)).toHaveStyle({ transform: "rotate(6deg)" });
  });
});
