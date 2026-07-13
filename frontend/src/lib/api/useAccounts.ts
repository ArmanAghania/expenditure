import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type Account = {
  id: number;
  name: string;
  currency: "IRR" | "USD" | "EUR" | "XAU";
  opening_balance: string; // Decimal serialized as a string -- never parse to Number
  current_balance: string; // Decimal serialized as a string -- never parse to Number. Live D-02 balance (opening_balance + signed transaction sum), annotated by the backend on every path since 04-06.
  is_archived: boolean;
  owner: number;
  created_at: string;
  updated_at: string;
};

export type AccountCreatePayload = {
  name: string;
  currency: Account["currency"];
  opening_balance: string;
};

export type AccountUpdatePayload = Partial<Omit<Account, "id" | "owner" | "created_at" | "updated_at">> & {
  id: number;
};

const ACCOUNTS_PATH = "/api/accounts/";
const ACCOUNTS_QUERY_KEY = ["accounts"] as const;

export function useAccountsQuery() {
  return useQuery({
    queryKey: ACCOUNTS_QUERY_KEY,
    queryFn: async (): Promise<Account[]> => {
      // DRF paginates /api/accounts/ (PAGE_SIZE=50) -- follow `next` until
      // exhausted so accounts past page 1 aren't silently dropped.
      const all: Account[] = [];
      let url: string | null = ACCOUNTS_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load accounts");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: AccountCreatePayload): Promise<Account> => {
      const res = await apiFetch(ACCOUNTS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create account");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
    },
  });
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: AccountUpdatePayload): Promise<Account> => {
      const res = await apiFetch(`${ACCOUNTS_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update account");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
    },
  });
}

export function useArchiveAccount() {
  const updateAccount = useUpdateAccount();
  return {
    ...updateAccount,
    mutateAsync: (id: number) => updateAccount.mutateAsync({ id, is_archived: true }),
  };
}

export function useUnarchiveAccount() {
  const updateAccount = useUpdateAccount();
  return {
    ...updateAccount,
    mutateAsync: (id: number) => updateAccount.mutateAsync({ id, is_archived: false }),
  };
}
