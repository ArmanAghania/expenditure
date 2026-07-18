import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";

// Re-exported so the goal dialog can inspect err.status===400 / err.body off the
// same module it consumes (mirrors useAssets re-export of ApiMutationError).
export type { ApiMutationError } from "./client";

// The auto-derived progress payload the goal card consumes (11-03 backend). Every
// money field is a Decimal serialized as a STRING -- NEVER coerced to a JS number
// (a large IRR figure loses precision through float parsing). The server owns every
// arithmetic step and pre-pivots BOTH current and target to default_currency; the
// client only formats the strings. `progress_pct` is a plain ratio string
// (current / target x 100) that MAY exceed 100 (over-funded) -- shown honestly in
// the label while the bar fill clamps at 100 (D-01 / GOAL-03).
export type GoalProgress = {
  current: string | null; // linked-balance total in default_currency, decimal string
  target: string; // the target in default_currency, decimal string
  progress_pct: string; // raw percentage (may exceed 100) -- a plain ratio, NOT money
  is_stale: boolean; // any linked asset's price is stale -> drives StalePriceBadge
  last_successful_fetch_at: string | null; // oldest stale source ISO -> StalePriceBadge
};

// A savings goal (GOAL-01/02/03). Target + deadline live in the goal's snapshotted
// `currency` (the user's default_currency at write time, D-01); the M2M links are
// owner-scoped account/asset PK arrays. Money stays a string end-to-end.
export type Goal = {
  id: number;
  name: string;
  target: string; // Decimal as STRING in the goal's snapshotted currency -- never Number
  currency: string; // snapshotted default_currency at write time (D-01 / RESEARCH A4)
  deadline: string; // "YYYY-MM-DD" (Gregorian on the wire)
  accounts: number[]; // linked account PKs (owner-scoped M2M)
  assets: number[]; // linked asset PKs (owner-scoped M2M)
  progress: GoalProgress;
};

// A create carries the goal identity + target + deadline (Gregorian ISO) + >=1
// linked account/asset PK. Money stays a positive decimal string -- never Number.
export type GoalCreatePayload = {
  name: string;
  target: string; // positive decimal string, in default_currency
  currency: string; // default_currency snapshot
  deadline: string; // Gregorian ISO (YYYY-MM-DD)
  accounts: number[];
  assets: number[];
};

export type GoalUpdatePayload = Partial<GoalCreatePayload> & { id: number };

const GOALS_PATH = "/api/goals/";

// Every goal mutation (create/update/delete) moves the list + its derived progress,
// so a single shared helper keeps the invalidation set from drifting across hooks.
export function invalidateGoals(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["goals"] });
}

export function useGoalsQuery() {
  return useQuery({
    queryKey: ["goals"],
    queryFn: async (): Promise<Goal[]> => {
      // DRF paginates /api/goals/ -- follow `next` until exhausted so goals past
      // page 1 aren't silently dropped (useAssetsQuery analog).
      const all: Goal[] = [];
      let url: string | null = GOALS_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load goals");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: GoalCreatePayload): Promise<Goal> => {
      const res = await apiFetch(GOALS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to create goal", res);
      return res.json();
    },
    onSuccess: () => invalidateGoals(queryClient),
  });
}

export function useUpdateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: GoalUpdatePayload): Promise<Goal> => {
      const res = await apiFetch(`${GOALS_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await apiMutationError("Failed to update goal", res);
      return res.json();
    },
    onSuccess: () => invalidateGoals(queryClient),
  });
}

export function useDeleteGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${GOALS_PATH}${id}/`, { method: "DELETE" });
      if (!res.ok) throw await apiMutationError("Failed to delete goal", res);
    },
    onSuccess: () => invalidateGoals(queryClient),
  });
}
