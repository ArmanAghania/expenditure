import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";

// Re-exported so the recurring/occurrence dialogs can inspect err.status===409
// / err.body.detail==="invalid_transition" off the same module they consume.
export type { ApiMutationError } from "./client";

export type RecurringKind = "bill" | "installment";
export type OccurrenceStatus = "unpaid" | "paid" | "overdue";

export type RecurringItem = {
  id: number;
  kind: RecurringKind;
  name: string;
  amount: string; // Decimal serialized as a string -- never parse to Number
  currency: "IRR" | "USD" | "EUR" | "XAU";
  linked_account: number; // FK to the account the generated expense posts to
  category: number;
  start_date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  next_due_date: string; // server-managed (06-05 rolls it forward) -- read-only
  installment_count: number | null; // null = open-ended bill; N = installment plan
  is_active: boolean;
  owner: number;
  created_at: string;
  updated_at: string;
};

export type Occurrence = {
  id: number;
  recurring_item: number;
  period: string; // e.g. "2026-08"
  due_date: string; // "YYYY-MM-DD" Gregorian
  expected_amount: string; // Decimal serialized as a string -- never parse to Number
  status: OccurrenceStatus; // server-managed -- never PATCHed by the client
  transaction: number | null; // back-link to the ledger row created on pay
};

export type RecurringItemCreatePayload = {
  kind: RecurringKind;
  name: string;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  currency: RecurringItem["currency"];
  linked_account: number; // required by the serializer (06-04) -- where the pay posts
  category: number;
  start_date: string;
  installment_count?: number | null;
};

// kind/start_date are immutable after create (UI-SPEC); status/next_due_date
// are server-managed and never appear in an update body.
export type RecurringItemUpdatePayload = Partial<
  Omit<RecurringItemCreatePayload, "kind" | "start_date">
> & {
  id: number;
  is_active?: boolean;
};

// The confirmed pay-occurrence payload (UI-SPEC §5): an expense, so no
// income_source. Money stays a string end-to-end.
export type ConfirmedPayPayload = {
  account: number;
  category: number;
  amount: string; // POSITIVE decimal string on the wire -- never parse to Number
  date: string; // "YYYY-MM-DD" Gregorian
  note?: string;
};

const RECURRING_ITEMS_PATH = "/api/recurring-items/";
const OCCURRENCES_PATH = "/api/occurrences/";

// Plain recurring-item CRUD moves the item list, the materialized occurrence
// rows, and the dashboard's upcoming/expected partitions.
function invalidateRecurring(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["recurring-items"] });
  queryClient.invalidateQueries({ queryKey: ["occurrences"] });
  queryClient.invalidateQueries({ queryKey: ["upcoming"] });
}

// Pitfall 6/8: paying an occurrence creates a ledger Transaction that moves an
// account balance, so BOTH ["accounts"] and ["transactions"] must be
// invalidated alongside the recurring/occurrence/upcoming keys (D-03).
function invalidatePayLedger(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["recurring-items"] });
  queryClient.invalidateQueries({ queryKey: ["occurrences"] });
  queryClient.invalidateQueries({ queryKey: ["accounts"] });
  queryClient.invalidateQueries({ queryKey: ["transactions"] });
  queryClient.invalidateQueries({ queryKey: ["upcoming"] });
}

export function useRecurringItemsQuery() {
  return useQuery({
    queryKey: ["recurring-items", "list"],
    queryFn: async (): Promise<RecurringItem[]> => {
      // DRF paginates -- follow `next` until exhausted (useAccountsQuery analog).
      const all: RecurringItem[] = [];
      let url: string | null = RECURRING_ITEMS_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load recurring items");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useOccurrencesQuery(recurringItemId: number) {
  return useQuery({
    queryKey: ["occurrences", "list", recurringItemId],
    queryFn: async (): Promise<Occurrence[]> => {
      const all: Occurrence[] = [];
      let url: string | null = `${OCCURRENCES_PATH}?recurring_item=${recurringItemId}`;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load occurrences");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateRecurringItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: RecurringItemCreatePayload): Promise<RecurringItem> => {
      const res = await apiFetch(RECURRING_ITEMS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to create recurring item", res);
      return res.json();
    },
    onSuccess: () => invalidateRecurring(queryClient),
  });
}

export function useUpdateRecurringItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: RecurringItemUpdatePayload): Promise<RecurringItem> => {
      const res = await apiFetch(`${RECURRING_ITEMS_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await apiMutationError("Failed to update recurring item", res);
      return res.json();
    },
    onSuccess: () => invalidateRecurring(queryClient),
  });
}

export function useDeleteRecurringItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${RECURRING_ITEMS_PATH}${id}/`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete recurring item");
    },
    onSuccess: () => invalidateRecurring(queryClient),
  });
}

// Pay goes ONLY through the dedicated @action endpoint (T-06-20) -- the client
// never PATCHes status. A non-ok (notably 409 invalid_transition on a
// double-pay) is thrown as a typed apiMutationError so the dialog can branch.
export function usePayOccurrence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: ConfirmedPayPayload;
    }): Promise<Occurrence> => {
      const res = await apiFetch(`${OCCURRENCES_PATH}${id}/pay/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to pay occurrence", res);
      return res.json();
    },
    onSuccess: () => invalidatePayLedger(queryClient),
  });
}
