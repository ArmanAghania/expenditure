import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type UserSettings = {
  locale: "fa" | "en";
  calendar_pref: "jalali" | "gregorian";
  default_currency: "IRR" | "USD" | "EUR" | "XAU";
  // GAME-04 / D-03: the achievements opt-out. When false, every gamification surface
  // (page, dashboard widget, nav badge, toast) is hidden, but progress keeps being
  // tracked server-side so nothing is lost on re-enable. Written via the existing
  // useUpdateUserSettings mutation (already accepts Partial<UserSettings>).
  gamification_enabled: boolean;
};

const SETTINGS_PATH = "/api/users/me/settings/";
const SETTINGS_QUERY_KEY = ["user-settings"] as const;

export function useUserSettingsQuery() {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: async (): Promise<UserSettings> => {
      const res = await apiFetch(SETTINGS_PATH);
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json();
    },
  });
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<UserSettings>): Promise<UserSettings> => {
      const res = await apiFetch(SETTINGS_PATH, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
    },
  });
}
