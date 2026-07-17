import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";
import type { AttachmentSummary } from "./useAttachments";

// Re-exported so the cheque dialogs can inspect err.status===409 /
// err.body.detail==="invalid_transition" off the same module they consume.
export type { ApiMutationError } from "./client";

export type ChequeDirection = "issued" | "received";
export type ChequeStatus = "pending" | "cashed" | "bounced" | "cancelled";

export type Cheque = {
  id: number;
  direction: ChequeDirection;
  counterparty: string;
  amount: string; // Decimal serialized as a string -- never parse to Number
  currency: "IRR" | "USD" | "EUR" | "XAU";
  due_date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  linked_account: number | null;
  cheque_number: string;
  bank_name: string;
  note: string;
  status: ChequeStatus; // server-managed FSM -- never PATCHed by the client
  transaction: number | null; // back-link to the ledger row created on cash
  owner: number;
  created_at: string;
  updated_at: string;
  // Read-only per-row attachments summary embedded by the 07-04 LIST serializer
  // (D-09). Additive; absent on create/update responses, so kept optional.
  attachments?: AttachmentSummary[];
};

export type ChequeFilters = {
  direction?: ChequeDirection;
  status?: ChequeStatus;
};

export type ChequeCreatePayload = {
  direction: ChequeDirection;
  counterparty: string;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  currency: Cheque["currency"];
  due_date: string;
  linked_account?: number | null; // required for issued, omitted for received
  cheque_number?: string;
  bank_name?: string;
  note?: string;
};

// status/transaction are server-managed (T-06-20) -- never in an update body.
export type ChequeUpdatePayload = Partial<Omit<ChequeCreatePayload, "direction">> & {
  id: number;
};

// The confirmed mark-cashed payload (D-12): received cheques also collect an
// income_source, issued cheques omit it. Money stays a string end-to-end.
export type ConfirmedCashPayload = {
  account: number;
  category: number;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  date: string; // "YYYY-MM-DD" Gregorian
  income_source?: number;
  note?: string;
};

const CHEQUES_PATH = "/api/cheques/";

export function toChequeQueryString(filters: ChequeFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue;
    params.set(key, String(value));
  }
  return params.toString();
}

// Plain CRUD moves the cheque list and the dashboard's upcoming/expected rows.
function invalidateCheques(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["cheques"] });
  queryClient.invalidateQueries({ queryKey: ["upcoming"] });
}

// Pitfall 6/8: cashing a cheque creates a ledger Transaction that moves an
// account balance, so BOTH ["accounts"] and ["transactions"] must be
// invalidated alongside ["cheques"]/["upcoming"] -- otherwise the UI shows
// money the user no longer has (D-03 discipline). Shared helper so the set
// cannot drift.
function invalidateCashLedger(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["cheques"] });
  queryClient.invalidateQueries({ queryKey: ["accounts"] });
  queryClient.invalidateQueries({ queryKey: ["transactions"] });
  queryClient.invalidateQueries({ queryKey: ["upcoming"] });
}

export function useChequesQuery(filters: ChequeFilters = {}) {
  return useQuery({
    queryKey: ["cheques", "list", filters],
    queryFn: async (): Promise<Cheque[]> => {
      // DRF paginates /api/cheques/ -- follow `next` until exhausted so
      // cheques past page 1 aren't silently dropped (useAccountsQuery analog).
      const qs = toChequeQueryString(filters);
      const all: Cheque[] = [];
      let url: string | null = qs ? `${CHEQUES_PATH}?${qs}` : CHEQUES_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load cheques");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: ChequeCreatePayload): Promise<Cheque> => {
      const res = await apiFetch(CHEQUES_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to create cheque", res);
      return res.json();
    },
    onSuccess: () => invalidateCheques(queryClient),
  });
}

export function useUpdateCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: ChequeUpdatePayload): Promise<Cheque> => {
      const res = await apiFetch(`${CHEQUES_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await apiMutationError("Failed to update cheque", res);
      return res.json();
    },
    onSuccess: () => invalidateCheques(queryClient),
  });
}

export function useDeleteCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${CHEQUES_PATH}${id}/`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete cheque");
    },
    onSuccess: () => invalidateCheques(queryClient),
  });
}

// Transitions go ONLY through the dedicated @action endpoints (T-06-20) -- the
// client never PATCHes status. A non-ok (notably 409 invalid_transition) is
// thrown as a typed apiMutationError so the dialog can branch on err.status.
export function useCashCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: ConfirmedCashPayload;
    }): Promise<Cheque> => {
      const res = await apiFetch(`${CHEQUES_PATH}${id}/cash/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to cash cheque", res);
      return res.json();
    },
    onSuccess: () => invalidateCashLedger(queryClient),
  });
}

export function useBounceCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<Cheque> => {
      const res = await apiFetch(`${CHEQUES_PATH}${id}/bounce/`, { method: "POST" });
      if (!res.ok) throw await apiMutationError("Failed to bounce cheque", res);
      return res.json();
    },
    onSuccess: () => invalidateCheques(queryClient),
  });
}

export function useCancelCheque() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<Cheque> => {
      const res = await apiFetch(`${CHEQUES_PATH}${id}/cancel/`, { method: "POST" });
      if (!res.ok) throw await apiMutationError("Failed to cancel cheque", res);
      return res.json();
    },
    onSuccess: () => invalidateCheques(queryClient),
  });
}
