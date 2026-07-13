import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch } from "./client";

export type TransactionKind = "expense" | "income" | "transfer";

export type Transaction = {
  id: number;
  kind: TransactionKind;
  account: number;
  category: number | null;
  income_source: number | null;
  amount: string; // SIGNED decimal serialized as a string -- never parse to Number
  date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  note: string;
  transfer_group: string | null;
  transfer_peer_account_name: string | null;
  owner: number;
  created_at: string;
  updated_at: string;
};

export type TransactionFilters = {
  date_from?: string;
  date_to?: string;
  account?: number;
  category?: number;
  amount_min?: string; // Decimal magnitude as a string -- never parse to Number
  amount_max?: string; // Decimal magnitude as a string -- never parse to Number
};

export type TransactionCreatePayload = {
  kind: Exclude<TransactionKind, "transfer">; // transfers go through /api/transfers/
  account: number;
  category: number;
  income_source?: number;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  date: string;
  note?: string;
};

export type TransactionUpdatePayload = Partial<Omit<TransactionCreatePayload, "kind">> & {
  id: number;
};

export type TransferPayload = {
  from_account: number;
  to_account: number;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  date: string;
  note?: string;
};

export type TransferUpdatePayload = TransferPayload & { transfer_group: string };

export type TransferResponse = {
  transfer_group: string;
  legs: Transaction[];
};

export type TransactionSummary = {
  // Per-currency groupings (D-06/D-07) -- totals are POSITIVE magnitude strings.
  spend_by_category: {
    [currency: string]: { category: number; name: string; total: string }[];
  };
  income_by_source: {
    [currency: string]: { income_source: number; name: string; total: string }[];
  };
};

export type TransactionPage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Transaction[];
};

const TRANSACTIONS_PATH = "/api/transactions/";
const TRANSFERS_PATH = "/api/transfers/";

export function toQueryString(filters: TransactionFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  return params.toString();
}

// Mutation failures carry the response status + parsed body so consumers
// (AddTransactionDialog) can map machine-readable backend codes -- e.g. the
// transfer endpoint's "same_account"/"currency_mismatch" 400s -- to
// field-level copy instead of only the generic error snackbar.
export type ApiMutationError = Error & { status?: number; body?: unknown };

async function apiMutationError(message: string, res: Response): Promise<ApiMutationError> {
  const err = new Error(message) as ApiMutationError;
  err.status = res.status;
  err.body = await res.json().catch(() => null);
  return err;
}

// Pitfall 8: every transaction/transfer mutation changed account balances, so
// BOTH key families must be invalidated. ["transactions"] prefix-matches the
// list AND summary keys. Shared helper so the pair cannot drift apart.
function invalidateLedger(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["transactions"] });
  queryClient.invalidateQueries({ queryKey: ["accounts"] });
}

export function useTransactionsInfiniteQuery(filters: TransactionFilters) {
  return useInfiniteQuery({
    // filters object in the key -- changing filters restarts pagination.
    queryKey: ["transactions", "list", filters],
    queryFn: async ({ pageParam }): Promise<TransactionPage> => {
      // Pitfall 7: follow DRF's `next` URL one page at a time via
      // fetchNextPage -- NEVER exhaust the (unbounded) ledger on mount.
      const url = pageParam ?? `${TRANSACTIONS_PATH}?${toQueryString(filters)}`;
      const res = await apiFetch(url);
      if (!res.ok) throw new Error("Failed to load transactions");
      return res.json();
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next,
  });
}

export function useTransactionsSummaryQuery(filters: TransactionFilters) {
  return useQuery({
    // D-09: one filter state, two queries -- same toQueryString serialization
    // as the list, same filters object in the key.
    queryKey: ["transactions", "summary", filters],
    queryFn: async (): Promise<TransactionSummary> => {
      const res = await apiFetch(`${TRANSACTIONS_PATH}summary/?${toQueryString(filters)}`);
      if (!res.ok) throw new Error("Failed to load transaction summary");
      return res.json();
    },
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TransactionCreatePayload): Promise<Transaction> => {
      const res = await apiFetch(TRANSACTIONS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create transaction");
      return res.json();
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: TransactionUpdatePayload): Promise<Transaction> => {
      const res = await apiFetch(`${TRANSACTIONS_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update transaction");
      return res.json();
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${TRANSACTIONS_PATH}${id}/`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete transaction");
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}

export function useCreateTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TransferPayload): Promise<TransferResponse> => {
      const res = await apiFetch(TRANSFERS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to create transfer", res);
      return res.json();
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}

export function useUpdateTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    // PATCH /api/transfers/{transfer_group}/ requires the FULL body -- the
    // backend rewrites both legs from complete new state (04-04 contract).
    mutationFn: async ({ transfer_group, ...body }: TransferUpdatePayload): Promise<TransferResponse> => {
      const res = await apiFetch(`${TRANSFERS_PATH}${transfer_group}/`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      if (!res.ok) throw await apiMutationError("Failed to update transfer", res);
      return res.json();
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}

export function useDeleteTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (transferGroup: string): Promise<void> => {
      const res = await apiFetch(`${TRANSFERS_PATH}${transferGroup}/`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete transfer");
    },
    onSuccess: () => {
      invalidateLedger(queryClient);
    },
  });
}
