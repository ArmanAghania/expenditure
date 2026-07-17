import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useAttachmentsQuery,
  useUploadAttachment,
  useDeleteAttachment,
  type Attachment,
} from "./useAttachments";
import { useAuthStore } from "../../auth/authStore";
import i18n from "../../i18n";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const ATTACHMENT: Attachment = {
  id: 7,
  transaction: 5,
  cheque: null,
  file_url: "https://seaweed.example/att/7.png?sig=abc",
  thumbnail_url: "https://seaweed.example/att/7-thumb.png?sig=abc",
  original_filename: "receipt.png",
  content_type: "image/png",
  size_bytes: 2048,
  created_at: "2026-07-17T00:00:00Z",
};

function page(results: Attachment[], next: string | null = null) {
  return new Response(
    JSON.stringify({ count: results.length, next, previous: null, results }),
    { status: 200 },
  );
}

function fileFixture() {
  return new File(["x"], "receipt.png", { type: "image/png" });
}

describe("useAttachments", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("useAttachmentsQuery", () => {
    it("GETs /api/attachments/?transaction=<id> for a transaction target", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(page([ATTACHMENT]));

      const { wrapper } = createWrapper();
      const { result } = renderHook(
        () => useAttachmentsQuery({ type: "transaction", id: 5 }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/attachments/?transaction=5",
        expect.anything(),
      );
      expect(result.current.data).toEqual([ATTACHMENT]);
    });

    it("GETs /api/attachments/?cheque=<id> for a cheque target", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(page([]));

      const { wrapper } = createWrapper();
      const { result } = renderHook(
        () => useAttachmentsQuery({ type: "cheque", id: 9 }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/attachments/?cheque=9",
        expect.anything(),
      );
    });
  });

  describe("useUploadAttachment", () => {
    it("POSTs a FormData{file, transaction} with NO Content-Type and double-invalidates ['transactions'] + ['attachments','transaction',id]", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(ATTACHMENT), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUploadAttachment(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ target: { type: "transaction", id: 5 }, file: fileFixture() });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/attachments/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      const body = (init as RequestInit).body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get("file")).toBeInstanceOf(File);
      expect(body.get("transaction")).toBe("5");
      expect(body.get("cheque")).toBeNull();
      // The apiFetch FormData guard must have kept Content-Type off the request.
      const sentHeaders = new Headers((init as RequestInit).headers);
      expect(sentHeaders.get("Content-Type")).toBeNull();
      expect(sentHeaders.get("Authorization")).toBe("Bearer fake-token");
      // D-09 row indicator refresh: host list + per-record key both invalidated.
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["attachments", "transaction", 5] });
    });

    it("appends a `cheque` field and invalidates ['cheques'] + ['attachments','cheque',id] for a cheque target", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...ATTACHMENT, transaction: null, cheque: 9 }), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUploadAttachment(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ target: { type: "cheque", id: 9 }, file: fileFixture() });
      });

      const [, init] = fetchMock.mock.calls[0];
      const body = (init as RequestInit).body as FormData;
      expect(body.get("cheque")).toBe("9");
      expect(body.get("transaction")).toBeNull();
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cheques"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["attachments", "cheque", 9] });
    });

    it("throws a typed apiMutationError carrying status + body on a 400", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "unsupported_type" }), { status: 400 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useUploadAttachment(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({ target: { type: "transaction", id: 5 }, file: fileFixture() }),
        ).rejects.toMatchObject({ status: 400, body: { detail: "unsupported_type" } });
      });
    });
  });

  describe("useDeleteAttachment", () => {
    it("DELETEs /api/attachments/{id}/ and invalidates the host list + per-record keys", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useDeleteAttachment(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ id: 7, target: { type: "transaction", id: 5 } });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/attachments/7/",
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["attachments", "transaction", 5] });
    });
  });

  describe("attachments i18n namespace", () => {
    it("resolves a representative key non-empty in both en and fa", async () => {
      const en = i18n.getFixedT("en", "attachments");
      const fa = i18n.getFixedT("fa", "attachments");
      expect(en("dropzonePrompt")).toBe("Drag files here or browse");
      expect(fa("dropzonePrompt")).toBe("فایل‌ها را اینجا بکشید یا انتخاب کنید");
      expect(en("deleteConfirmTitle")).toBe("Delete this attachment?");
      expect(fa("deleteConfirmTitle").length).toBeGreaterThan(0);
      // English count pluralizes; Persian uses its single form.
      expect(en("count", { count: 3 })).toBe("3 attachments");
      expect(fa("count", { count: 3 })).toBe("3 پیوست");
    });
  });
});
