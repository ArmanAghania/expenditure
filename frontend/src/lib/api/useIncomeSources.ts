import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type IncomeSource = {
  id: number;
  name: string;
  is_archived: boolean;
  owner: number;
  created_at: string;
  updated_at: string;
};

export type IncomeSourceCreatePayload = {
  name: string;
};

export type IncomeSourceUpdatePayload = Partial<
  Omit<IncomeSource, "id" | "owner" | "created_at" | "updated_at">
> & {
  id: number;
};

const INCOME_SOURCES_PATH = "/api/income-sources/";
const INCOME_SOURCES_QUERY_KEY = ["income-sources"] as const;

export function useIncomeSourcesQuery() {
  return useQuery({
    queryKey: INCOME_SOURCES_QUERY_KEY,
    queryFn: async (): Promise<IncomeSource[]> => {
      // DRF paginates /api/income-sources/ (PAGE_SIZE=50) -- follow `next`
      // until exhausted so sources past page 1 aren't silently dropped.
      // Exhaust-all-pages is CORRECT here: income sources are bounded picker
      // data like categories (Pitfall 7's bounded-data exception) -- the
      // unbounded transactions list uses useInfiniteQuery instead.
      const all: IncomeSource[] = [];
      let url: string | null = INCOME_SOURCES_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load income sources");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateIncomeSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: IncomeSourceCreatePayload): Promise<IncomeSource> => {
      const res = await apiFetch(INCOME_SOURCES_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create income source");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INCOME_SOURCES_QUERY_KEY });
    },
  });
}

export function useUpdateIncomeSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: IncomeSourceUpdatePayload): Promise<IncomeSource> => {
      const res = await apiFetch(`${INCOME_SOURCES_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update income source");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INCOME_SOURCES_QUERY_KEY });
    },
  });
}

// D-05: income sources are archived (reversible), never deleted -- no delete
// mutation exists by design.

export function useArchiveIncomeSource() {
  const updateIncomeSource = useUpdateIncomeSource();
  return {
    ...updateIncomeSource,
    mutateAsync: (id: number) => updateIncomeSource.mutateAsync({ id, is_archived: true }),
  };
}

export function useUnarchiveIncomeSource() {
  const updateIncomeSource = useUpdateIncomeSource();
  return {
    ...updateIncomeSource,
    mutateAsync: (id: number) => updateIncomeSource.mutateAsync({ id, is_archived: false }),
  };
}
