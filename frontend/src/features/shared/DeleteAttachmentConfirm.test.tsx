import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Attachment, AttachmentTarget } from "../../lib/api/useAttachments";
import { DeleteAttachmentConfirm } from "./DeleteAttachmentConfirm";

// The confirm's only side effect is useDeleteAttachment().mutateAsync; mock it so
// each test drives the success / failure branch deterministically.
const h = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
}));

vi.mock("../../lib/api/useAttachments", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../lib/api/useAttachments")>();
  return { ...actual, useDeleteAttachment: () => ({ mutateAsync: h.mutateAsync }) };
});

const target: AttachmentTarget = { type: "transaction", id: 5 };

const attachment: Attachment = {
  id: 9,
  transaction: 5,
  cheque: null,
  file_url: "https://seaweed.test/full/9.jpg?sig=abc",
  thumbnail_url: "https://seaweed.test/thumb/9.jpg?sig=abc",
  original_filename: "receipt.jpg",
  content_type: "image/jpeg",
  size_bytes: 2048,
  created_at: "2026-07-17T00:00:00Z",
};

function renderConfirm(over: Partial<React.ComponentProps<typeof DeleteAttachmentConfirm>> = {}) {
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  const onError = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <DeleteAttachmentConfirm
            open
            onClose={onClose}
            attachment={attachment}
            target={target}
            onDeleted={onDeleted}
            onError={onError}
            {...over}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose, onDeleted, onError };
}

describe("DeleteAttachmentConfirm", () => {
  beforeEach(() => {
    h.mutateAsync = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows the Destructive confirm copy + irreversibility body", () => {
    renderConfirm();
    expect(screen.getByText("Delete this attachment?")).toBeInTheDocument();
    expect(
      screen.getByText("This permanently removes the file. It can't be undone."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep" })).toBeInTheDocument();
  });

  it("the Delete button carries the Destructive (error) action color", () => {
    renderConfirm();
    const del = screen.getByRole("button", { name: "Delete" });
    expect(del.className).toMatch(/MuiButton-colorError/);
  });

  it("confirming deletes with the id + target and fires onDeleted", async () => {
    const user = userEvent.setup();
    const { onDeleted } = renderConfirm();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(h.mutateAsync).toHaveBeenCalledWith({ id: 9, target });
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("a delete failure fires onError('deleteError')", async () => {
    h.mutateAsync = vi.fn().mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    const { onError, onDeleted } = renderConfirm();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onError).toHaveBeenCalledWith("deleteError");
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("offers no reversal affordance anywhere in the flow (bytes are gone)", () => {
    renderConfirm();
    // The only two actions are the Destructive confirm and the neutral dismiss.
    expect(
      screen.queryByRole("button", { name: /reverse|revert|restore/i }),
    ).not.toBeInTheDocument();
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(expect.arrayContaining(["Delete", "Keep"]));
    expect(buttons).toHaveLength(2);
  });
});
