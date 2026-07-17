import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Attachment } from "../../lib/api/useAttachments";
import { AttachmentLightbox } from "./AttachmentLightbox";

function makeImage(id: number): Attachment {
  return {
    id,
    transaction: 1,
    cheque: null,
    file_url: `https://seaweed.test/full/${id}.jpg?sig=abc`,
    thumbnail_url: `https://seaweed.test/thumb/${id}.jpg?sig=abc`,
    original_filename: `photo-${id}.jpg`,
    content_type: "image/jpeg",
    size_bytes: 2048,
    created_at: "2026-07-17T00:00:00Z",
  };
}

function renderLightbox(props: {
  images: Attachment[];
  index: number;
  onIndexChange?: (i: number) => void;
  onClose?: () => void;
}) {
  const onIndexChange = props.onIndexChange ?? vi.fn();
  const onClose = props.onClose ?? vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>
        <AttachmentLightbox
          open
          images={props.images}
          index={props.index}
          onIndexChange={onIndexChange}
          onClose={onClose}
        />
      </LocaleProvider>
    </I18nextProvider>,
  );
  return { onIndexChange, onClose };
}

describe("AttachmentLightbox", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the current image from its presigned file_url", () => {
    const images = [makeImage(1), makeImage(2)];
    renderLightbox({ images, index: 0 });
    const img = screen.getByRole("img", { name: /photo-1/ });
    expect(img).toHaveAttribute("src", images[0].file_url);
  });

  it("advances to the next image via the next control", () => {
    const images = [makeImage(1), makeImage(2)];
    const { onIndexChange } = renderLightbox({ images, index: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it("steps back via the previous control", () => {
    const images = [makeImage(1), makeImage(2)];
    const { onIndexChange } = renderLightbox({ images, index: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(onIndexChange).toHaveBeenCalledWith(0);
  });

  it("renders a '{current} of {total}' counter", () => {
    const images = [makeImage(1), makeImage(2), makeImage(3)];
    renderLightbox({ images, index: 0 });
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("Escape closes the lightbox", () => {
    const images = [makeImage(1)];
    const { onClose } = renderLightbox({ images, index: 0 });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the reopen-to-refresh error when the presigned image fails to load", () => {
    const images = [makeImage(1)];
    renderLightbox({ images, index: 0 });
    fireEvent.error(screen.getByRole("img", { name: /photo-1/ }));
    expect(
      screen.getByText("Couldn't load this image. Reopen it to try again."),
    ).toBeInTheDocument();
  });
});
