import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { AttachmentTarget } from "../../lib/api/useAttachments";
import { AttachmentIndicator } from "./AttachmentIndicator";

// The dialog composes the 07-05 gallery + uploader (own data hooks). Mock them so
// the indicator tests focus on the row-level variants/states and the open wiring,
// not the dialog's internals.
vi.mock("./AttachmentGallery", () => ({
  AttachmentGallery: () => <div data-testid="gallery" />,
}));
vi.mock("./AttachmentUploader", () => ({
  AttachmentUploader: () => <div data-testid="uploader" />,
}));

type Summary = { id: number; thumbnail_url: string | null; content_type: string };

const target: AttachmentTarget = { type: "transaction", id: 5 };

function renderIndicator(summary: Summary[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AttachmentIndicator target={target} summary={summary} subtitle="Groceries" />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const img = (id: number): Summary => ({
  id,
  thumbnail_url: `https://seaweed.test/thumb/${id}.jpg?sig=x`,
  content_type: "image/jpeg",
});
const pdf = (id: number): Summary => ({ id, thumbnail_url: null, content_type: "application/pdf" });

describe("AttachmentIndicator", () => {
  it("no attachments -> an accent attach icon-button ('Add a receipt')", () => {
    renderIndicator([]);
    expect(screen.getByRole("button", { name: "Add a receipt" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("one attachment -> a 40px thumbnail", () => {
    renderIndicator([img(1)]);
    const thumb = screen.getByRole("img");
    expect(thumb).toHaveAttribute("src", img(1).thumbnail_url);
  });

  it("several attachments -> a paperclip glyph + a neutral Badge count", () => {
    renderIndicator([img(1), img(2), img(3)]);
    // The count is shown on the badge; no single-thumbnail <img> in this variant.
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("clicking the indicator opens the AttachmentsDialog", async () => {
    const user = userEvent.setup();
    renderIndicator([img(1)]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("gallery")).toBeInTheDocument();
    expect(screen.getByTestId("uploader")).toBeInTheDocument();
  });

  it("the empty-state attach affordance opens the dialog straight into the uploader", async () => {
    const user = userEvent.setup();
    renderIndicator([]);
    await user.click(screen.getByRole("button", { name: "Add a receipt" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("uploader")).toBeInTheDocument();
  });

  it("carries no semantic (success) color — the indicator is neutral (D-09)", () => {
    renderIndicator([img(1), img(2)]);
    const btn = screen.getByRole("button");
    expect(btn.className).not.toMatch(/colorSuccess/);
    // and the badge is not a success/error colored badge
    expect(document.querySelector(".MuiBadge-colorSuccess")).toBeNull();
  });

  it("single-thumbnail state: loading shows a spinner until the image resolves", () => {
    renderIndicator([img(1)]);
    // Before the <img> load fires, a placeholder spinner overlays the tile.
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("single-thumbnail state: a broken thumbnail shows a neutral BrokenImage, still clickable", async () => {
    const user = userEvent.setup();
    renderIndicator([img(1)]);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByTestId("broken-thumbnail")).toBeInTheDocument();
    // still opens the dialog
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("a single PDF renders a neutral PDF glyph tile (no <img>)", () => {
    renderIndicator([pdf(2)]);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByTestId("pdf-thumbnail")).toBeInTheDocument();
  });
});
