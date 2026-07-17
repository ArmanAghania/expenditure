import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { AttachmentTarget } from "../../lib/api/useAttachments";
import { AttachmentsDialog } from "./AttachmentsDialog";

// Mock the 07-05 children so this test asserts only the composition (gallery on
// top, immediate uploader below) + the title/subtitle chrome, not their internals.
const galleryProps = vi.hoisted(() => ({ target: null as unknown }));
const uploaderProps = vi.hoisted(() => ({ mode: "", target: null as unknown }));

vi.mock("./AttachmentGallery", () => ({
  AttachmentGallery: (props: { target: unknown }) => {
    galleryProps.target = props.target;
    return <div data-testid="gallery" />;
  },
}));
vi.mock("./AttachmentUploader", () => ({
  AttachmentUploader: (props: { mode: string; target: unknown }) => {
    uploaderProps.mode = props.mode;
    uploaderProps.target = props.target;
    return <div data-testid="uploader" />;
  },
}));

const target: AttachmentTarget = { type: "cheque", id: 7 };

function renderDialog(open = true) {
  const onClose = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AttachmentsDialog open={open} onClose={onClose} target={target} subtitle="ACME Corp" />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

describe("AttachmentsDialog", () => {
  it("renders the 'Attachments' title + the record subtitle", () => {
    renderDialog();
    expect(screen.getByText("Attachments")).toBeInTheDocument();
    expect(screen.getByText("ACME Corp")).toBeInTheDocument();
  });

  it("composes the gallery (top) + the immediate uploader (bottom) for the target", () => {
    renderDialog();
    expect(screen.getByTestId("gallery")).toBeInTheDocument();
    expect(screen.getByTestId("uploader")).toBeInTheDocument();
    expect(uploaderProps.mode).toBe("immediate");
    expect(uploaderProps.target).toEqual(target);
    expect(galleryProps.target).toEqual(target);
  });

  it("offers a neutral Cancel/close affordance", () => {
    const { onClose } = renderDialog();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    cancel.click();
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing when closed", () => {
    renderDialog(false);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
