import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createRef } from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { AttachmentTarget } from "../../lib/api/useAttachments";
import {
  AttachmentUploader,
  type AttachmentUploaderHandle,
} from "./AttachmentUploader";

// The upload mutation is the only useAttachments export this component touches;
// mock it so each test can assert the EXACT {target, file} payload (or its
// absence in staged mode) without a real network call.
const h = vi.hoisted(() => ({
  uploadMutate: vi.fn(),
}));

vi.mock("../../lib/api/useAttachments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAttachments")>();
  return {
    ...actual,
    useUploadAttachment: () => ({ mutateAsync: h.uploadMutate, isPending: false }),
  };
});

function makeFile(name: string, type: string, size = 1024): File {
  const file = new File(["x"], name, { type });
  // Override size WITHOUT allocating the real byte buffer (10MB+ files).
  Object.defineProperty(file, "size", { value: size });
  return file;
}

// Drive the hidden input directly (fireEvent.change) rather than user.upload,
// which silently drops files failing the input's own `accept` filter — we must
// exercise the component's OWN client pre-validation on rejected types.
function selectFiles(input: HTMLInputElement, files: File[]) {
  fireEvent.change(input, { target: { files } });
}

function renderUploader(props: {
  mode: "staged" | "immediate";
  target?: AttachmentTarget;
  ref?: React.Ref<AttachmentUploaderHandle>;
}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AttachmentUploader mode={props.mode} target={props.target} ref={props.ref} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  const input = result.container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  return { input };
}

describe("AttachmentUploader", () => {
  beforeEach(() => {
    h.uploadMutate.mockReset();
    h.uploadMutate.mockResolvedValue({ id: 1 });
  });
  afterEach(() => vi.restoreAllMocks());

  it("renders a hidden multi-file input restricted to the accepted types", () => {
    const { input } = renderUploader({ mode: "immediate", target: { type: "transaction", id: 5 } });
    expect(input).toHaveAttribute("multiple");
    expect(input).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp,image/heic,application/pdf",
    );
  });

  it("rejects a >10 MB file as an inline error row and never uploads it", async () => {
    const { input } = renderUploader({ mode: "immediate", target: { type: "transaction", id: 5 } });
    const big = makeFile("huge.jpg", "image/jpeg", 11 * 1024 * 1024);
    selectFiles(input, [big]);
    expect(await screen.findByText("This file is larger than 10 MB.")).toBeInTheDocument();
    expect(h.uploadMutate).not.toHaveBeenCalled();
  });

  it("rejects an unsupported file type as an inline error row and never uploads it", async () => {
    const { input } = renderUploader({ mode: "immediate", target: { type: "transaction", id: 5 } });
    const bad = makeFile("notes.txt", "text/plain", 2048);
    selectFiles(input, [bad]);
    expect(await screen.findByText("This file type isn't supported.")).toBeInTheDocument();
    expect(h.uploadMutate).not.toHaveBeenCalled();
  });

  it("immediate mode uploads an accepted image at once via useUploadAttachment", async () => {
    const target: AttachmentTarget = { type: "transaction", id: 7 };
    const { input } = renderUploader({ mode: "immediate", target });
    const ok = makeFile("receipt.png", "image/png", 4096);
    selectFiles(input, [ok]);
    await waitFor(() =>
      expect(h.uploadMutate).toHaveBeenCalledWith({ target, file: ok }),
    );
  });

  it("staged mode hides the inline Retry link on an errored row (WR-05)", async () => {
    // A staged upload has no concrete target until the parent record saves, so a
    // per-row Retry would be a no-op. It must not be shown; the parent re-submit
    // (uploadStaged) re-sends errored staged rows instead.
    h.uploadMutate.mockRejectedValue(new Error("boom"));
    const ref = createRef<AttachmentUploaderHandle>();
    const { input } = renderUploader({ mode: "staged", ref });
    const ok = makeFile("receipt.webp", "image/webp", 4096);
    selectFiles(input, [ok]);
    await ref.current!.uploadStaged({ type: "cheque", id: 42 });
    // The row is in the error state...
    expect(await screen.findByText("Upload failed.")).toBeInTheDocument();
    // ...but NO inline Retry affordance is offered in staged mode.
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("staged mode lists an accepted file but does NOT upload until uploadStaged is invoked", async () => {
    const ref = createRef<AttachmentUploaderHandle>();
    const { input } = renderUploader({ mode: "staged", ref });
    const ok = makeFile("receipt.webp", "image/webp", 4096);
    selectFiles(input, [ok]);
    // Listed (filename visible) but not uploaded.
    expect(screen.getByText("receipt.webp")).toBeInTheDocument();
    expect(h.uploadMutate).not.toHaveBeenCalled();
    // The host fires the deferred upload against the freshly-created record id.
    const target: AttachmentTarget = { type: "cheque", id: 42 };
    await ref.current!.uploadStaged(target);
    await waitFor(() =>
      expect(h.uploadMutate).toHaveBeenCalledWith({ target, file: ok }),
    );
  });
});
