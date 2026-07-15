import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

// Per-user channel toggles + global lead time (D-05/D-06). 1:1 row
// auto-created by a backend signal; the endpoint is no-ID-in-URL like
// /api/users/me/settings/ -- this module mirrors useUserSettings.ts exactly.
export type NotificationPreferences = {
  in_app_enabled: boolean;
  email_enabled: boolean;
  telegram_enabled: boolean;
  lead_time_days: number; // integer 0-30 (backend-validated)
};

const PREFERENCES_PATH = "/api/notifications/preferences/";
const PREFERENCES_QUERY_KEY = ["notification-preferences"] as const;

export function useNotificationPreferencesQuery() {
  return useQuery({
    queryKey: PREFERENCES_QUERY_KEY,
    queryFn: async (): Promise<NotificationPreferences> => {
      const res = await apiFetch(PREFERENCES_PATH);
      if (!res.ok) throw new Error("Failed to load notification preferences");
      return res.json();
    },
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: Partial<NotificationPreferences>,
    ): Promise<NotificationPreferences> => {
      const res = await apiFetch(PREFERENCES_PATH, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to save notification preferences");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PREFERENCES_QUERY_KEY });
    },
  });
}
