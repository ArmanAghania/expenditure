import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Attachment, AttachmentTarget } from "../../lib/api/useAttachments";
import { AttachmentGallery } from "./AttachmentGallery";

// The gallery's only data source is useAttachmentsQuery; mock it so each test
// drives the loading / error / empty / populated branch deterministically.
const h = vi.hoisted(() => ({
  query: { data: [] as Attachment[], isLoading: false, isError: false },
}));

vi.mock("../../lib/api/useAttachments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAttachments")>();
  return { ...actual, useAttachmentsQuery: () => h.query };
});

function makeAttachment(over: Partial<Attachment>): Attachment {
  return {
    id: 1,
    transaction: 1,
    cheque: null,
    file_url: "https://seaweed.test/full/1.jpg?sig=abc",
    thumbnail_url: "https://seaweed.test/thumb/1.jpg?sig=abc",
    original_filename: "receipt.jpg",
    content_type: "image/jpeg",
    size_bytes: 2048,
    created_at: "2026-07-17T00:00:00Z",
    ...over,
  };
}

const target: AttachmentTarget = { type: "transaction", id: 5 };

function renderGallery(onRequestDelete = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AttachmentGallery target={target} onRequestDelete={onRequestDelete} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onRequestDelete };
}

describe("AttachmentGallery", () => {
  beforeEach(() => {
    h.query = { data: [], isLoading: false, isError: false };
  });
  afterEach(() => vi.restoreAllMocks());

  it("loading state renders a progress indicator", () => {
    h.query = { data: [], isLoading: true, isError: false };
    renderGallery();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("error state renders an alert", () => {
    h.query = { data: [], isLoading: false, isError: true };
    renderGallery();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("empty state renders the 'No attachments yet.' copy", () => {
    renderGallery();
    expect(screen.getByText("No attachments yet.")).toBeInTheDocument();
  });

  it("clicking an image tile opens the lightbox (not a new tab)", async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    h.query = { data: [makeAttachment({})], isLoading: false, isError: false };
    renderGallery();
    await user.click(screen.getByRole("button", { name: "receipt.jpg" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("clicking a PDF tile opens its presigned URL in a new tab, never the lightbox", async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const pdf = makeAttachment({
      id: 2,
      original_filename: "invoice.pdf",
      content_type: "application/pdf",
      thumbnail_url: null,
      file_url: "https://seaweed.test/full/2.pdf?sig=xyz",
    });
    h.query = { data: [pdf], isLoading: false, isError: false };
    renderGallery();
    await user.click(screen.getByRole("button", { name: "invoice.pdf" }));
    expect(openSpy).toHaveBeenCalledWith(pdf.file_url, "_blank", "noopener");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("the per-tile delete control emits onRequestDelete for that attachment", async () => {
    const user = userEvent.setup();
    const attachment = makeAttachment({ id: 9 });
    h.query = { data: [attachment], isLoading: false, isError: false };
    const { onRequestDelete } = renderGallery();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onRequestDelete).toHaveBeenCalledWith(attachment);
  });
});
