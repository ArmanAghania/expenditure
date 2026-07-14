import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";

export type CategoryType = "expense" | "income";

export type Category = {
  id: number;
  name: string;
  category_type: CategoryType;
  owner: number;
  created_at: string;
  updated_at: string;
};

export type CategoryCreatePayload = {
  name: string;
  category_type: CategoryType;
};

export type CategoryUpdatePayload = Partial<Omit<Category, "id" | "owner" | "created_at" | "updated_at">> & {
  id: number;
};

const CATEGORIES_PATH = "/api/categories/";

function categoriesQueryKey(categoryType: CategoryType) {
  return ["categories", categoryType] as const;
}

function invalidateBothCategoryLists(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: categoriesQueryKey("expense") });
  queryClient.invalidateQueries({ queryKey: categoriesQueryKey("income") });
}

export function useCategoriesQuery(categoryType: CategoryType) {
  return useQuery({
    queryKey: categoriesQueryKey(categoryType),
    queryFn: async (): Promise<Category[]> => {
      // DRF paginates /api/categories/ (PAGE_SIZE=50) -- follow `next` until
      // exhausted so categories past page 1 aren't silently dropped.
      const all: Category[] = [];
      let url: string | null = `${CATEGORIES_PATH}?category_type=${categoryType}`;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load categories");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CategoryCreatePayload): Promise<Category> => {
      const res = await apiFetch(CATEGORIES_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create category");
      return res.json();
    },
    onSuccess: () => {
      invalidateBothCategoryLists(queryClient);
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: CategoryUpdatePayload): Promise<Category> => {
      const res = await apiFetch(`${CATEGORIES_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update category");
      return res.json();
    },
    onSuccess: () => {
      invalidateBothCategoryLists(queryClient);
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${CATEGORIES_PATH}${id}/`, {
        method: "DELETE",
      });
      // Pitfall 1's frontend half: ledger rows PROTECT their category, so the
      // backend answers 409 {"detail": "in_use"} -- surface the status (via
      // the shared ApiMutationError shape) so the page can branch on it.
      if (!res.ok) throw await apiMutationError("Failed to delete category", res);
    },
    onSuccess: () => {
      invalidateBothCategoryLists(queryClient);
    },
  });
}
