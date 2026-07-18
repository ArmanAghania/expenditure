import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useNetWorthQuery,
  useNetWorthTrendQuery,
  downloadExport,
  filenameFromContentDisposition,
  type NetWorth,
  type NetWorthTrend,
} from "./useNetWorth";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Money/value fields are decimal STRINGS on the wire (D-13) -- a large IRR figure
// would lose precision through Number(), so the hooks keep them as strings.
const NET_WORTH: NetWorth = {
  default_currency: "IRR",
  total: "123456789012.500",
  is_stale: true,
  last_successful_fetch_at: "2026-07-17T09:00:00Z",
  breakdown: [
    { key: "accounts", amount: "80000000000.000" },
    { key: "gold", amount: "45000000000.000" },
    { key: "chequesPayable", amount: "-1543210987.500" },
  ],
};

const TREND: NetWorthTrend = {
  default_currency: "IRR",
  exact_from: "2026-07-01",
  points: [
    { date: "2026-05-01", value: "100000000000.000", approximate: true },
    { date: "2026-06-01", value: "110000000000.000", approximate: true },
    { date: "2026-07-01", value: "123456789012.500", approximate: false },
  ],
};

describe("useNetWorth", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("useNetWorthQuery", () => {
    it("fetches the aggregate, keyed [net-worth], keeping money as strings", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse(NET_WORTH));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useNetWorthQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/reporting/net-worth/",
        expect.anything(),
      );
      // The payload survives as decimal strings -- never coerced to a number.
      expect(result.current.data).toEqual(NET_WORTH);
      expect(typeof result.current.data?.total).toBe("string");
      expect(typeof result.current.data?.breakdown[0].amount).toBe("string");
    });

    it("throws on a non-ok response", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(null, { status: 500 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useNetWorthQuery(), { wrapper });

      await waitFor(() => expect(result.current.isError).toBe(true));
    });
  });

  describe("useNetWorthTrendQuery", () => {
    it("builds the range query string + trend key and keeps values as strings", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse(TREND));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useNetWorthTrendQuery("6m"), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/reporting/net-worth/trend/?range=6m",
        expect.anything(),
      );
      expect(result.current.data).toEqual(TREND);
      expect(typeof result.current.data?.points[0].value).toBe("string");
      expect(result.current.data?.points[0].approximate).toBe(true);
      expect(result.current.data?.points[2].approximate).toBe(false);
    });

    it("keys distinct ranges independently", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(jsonResponse(TREND));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useNetWorthTrendQuery("1y"), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/reporting/net-worth/trend/?range=1y",
        expect.anything(),
      );
    });
  });

  describe("downloadExport", () => {
    it("fetches the ZIP as a Blob and triggers a browser download on 200", async () => {
      const blob = new Blob(["zip-bytes"], { type: "application/zip" });
      // A hand-rolled Response mock: undici's Response(blob) tries to stream the
      // Blob (unsupported in jsdom), so expose ok + a blob() resolver directly.
      const res = {
        ok: true,
        blob: () => Promise.resolve(blob),
        headers: new Headers(),
      } as unknown as Response;
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res);

      const createObjectURL = vi.fn((_blob: Blob) => "blob:mock-url");
      const revokeObjectURL = vi.fn();
      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL,
        revokeObjectURL,
      });
      const click = vi.fn();
      const anchor = document.createElement("a");
      anchor.click = click;
      const createElement = vi
        .spyOn(document, "createElement")
        .mockReturnValueOnce(anchor);

      await downloadExport();

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
      expect(anchor.download).toBe("expenditure-export.zip");
      expect(click).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");

      createElement.mockRestore();
      vi.unstubAllGlobals();
    });

    it("adopts the server's dated Content-Disposition filename over the client fallback (IN-05)", async () => {
      const blob = new Blob(["zip-bytes"], { type: "application/zip" });
      const res = {
        ok: true,
        blob: () => Promise.resolve(blob),
        headers: new Headers({
          "Content-Disposition": 'attachment; filename="expenditure-export-2026-07-18.zip"',
        }),
      } as unknown as Response;
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res);

      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL: vi.fn(() => "blob:mock-url"),
        revokeObjectURL: vi.fn(),
      });
      const anchor = document.createElement("a");
      anchor.click = vi.fn();
      const createElement = vi
        .spyOn(document, "createElement")
        .mockReturnValueOnce(anchor);

      await downloadExport();

      // The saved name carries the server's date stamp, not the static fallback.
      expect(anchor.download).toBe("expenditure-export-2026-07-18.zip");

      createElement.mockRestore();
      vi.unstubAllGlobals();
    });

    it("throws on a non-ok export response (so the button can snackbar)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(null, { status: 500 }),
      );
      const createObjectURL = vi.fn();
      vi.stubGlobal("URL", { ...URL, createObjectURL });

      await expect(downloadExport()).rejects.toThrow("export failed");
      expect(createObjectURL).not.toHaveBeenCalled();

      vi.unstubAllGlobals();
    });
  });

  describe("filenameFromContentDisposition", () => {
    it("parses a plain filename", () => {
      expect(
        filenameFromContentDisposition('attachment; filename="a-2026-07-18.zip"'),
      ).toBe("a-2026-07-18.zip");
    });

    it("returns null for a missing or filename-less header", () => {
      expect(filenameFromContentDisposition(null)).toBeNull();
      expect(filenameFromContentDisposition("attachment")).toBeNull();
    });
  });
});
