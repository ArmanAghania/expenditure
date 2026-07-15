import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";
import { useAuthStore } from "../../auth/authStore";

// In-app notification row -- title/body are stored pre-rendered server-side in
// the owner's UserSettings.locale at dispatch time (05-UI-SPEC numeral rules:
// point-in-time message semantics; the UI never re-translates them).
export type Notification = {
  id: number;
  title: string;
  body: string;
  link: string | null; // client route string, or null (e.g. the test event)
  read_at: string | null; // ISO datetime; null means unread
  created_at: string;
};

export type TelegramStatus = {
  configured: boolean; // server has TELEGRAM_BOT_TOKEN set
  linked: boolean;
  bot_username: string;
};

export type TelegramLinkCode = {
  code: string;
  deep_link: string;
  expires_at: string;
};

const NOTIFICATIONS_PATH = "/api/notifications/";
const UNREAD_COUNT_QUERY_KEY = ["notifications", "unread-count"] as const;
const LIST_QUERY_KEY = ["notifications", "list"] as const;
const TELEGRAM_STATUS_QUERY_KEY = ["notifications", "telegram-status"] as const;

// Badge count source (05-RESEARCH Pattern 4 -- first refetchInterval use in
// the repo). Polls only while authenticated (D-04: the bell is an
// authenticated-only surface; T-05-20: no background polling while logged out).
export function useUnreadNotificationCount() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: UNREAD_COUNT_QUERY_KEY,
    queryFn: async (): Promise<{ count: number }> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}unread-count/`);
      if (!res.ok) throw new Error("Failed to load unread count");
      return res.json();
    },
    enabled: status === "authenticated",
    refetchInterval: 30_000,
    // refetchOnWindowFocus: true is the v5 default -- kept
  });
}

// Dropdown list: the FIRST page only (dropdown renders the 10 most recent;
// D-04 defers any /notifications history page -- deliberately NOT the
// useAccounts cursor-following convention). `enabled` is the caller's
// menu-open state, additionally gated on authentication.
export function useNotificationsList(enabled: boolean) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: LIST_QUERY_KEY,
    queryFn: async (): Promise<Notification[]> => {
      const res = await apiFetch(NOTIFICATIONS_PATH);
      if (!res.ok) throw new Error("Failed to load notifications");
      const data = await res.json();
      return data.results as Notification[];
    },
    enabled: enabled && status === "authenticated",
  });
}

// Per-item mark-read (exact D-04 semantics: click marks that row only).
// Invalidates BOTH the badge count and the list so the dot and badge update
// immediately -- the established invalidateQueries convention.
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<Notification> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}${id}/mark-read/`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to mark notification read");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: UNREAD_COUNT_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

// D-07 test send. Throws apiMutationError so callers can branch on
// err.status === 429 for the rate-limit-specific Snackbar copy (rendered copy
// comes from i18n keys keyed off the status -- the body is never echoed,
// T-05-19). Success invalidates count + list: with in-app enabled, the badge
// incrementing is itself living proof the pipeline works (UI-SPEC section 2d).
export function useSendTestNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<{ queued: boolean }> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}test/`, { method: "POST" });
      if (!res.ok) throw await apiMutationError("Failed to send test notification", res);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: UNREAD_COUNT_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

// Telegram linking status (D-01). No polling by default; 05-08's
// waiting-for-link state passes { refetchInterval: 5_000 } while the user is
// off tapping Start in Telegram.
export function useTelegramStatus(options?: { refetchInterval?: number | false }) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: TELEGRAM_STATUS_QUERY_KEY,
    queryFn: async (): Promise<TelegramStatus> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}telegram/`);
      if (!res.ok) throw new Error("Failed to load Telegram status");
      return res.json();
    },
    enabled: status === "authenticated",
    refetchInterval: options?.refetchInterval ?? false,
  });
}

export function useCreateTelegramLinkCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<TelegramLinkCode> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}telegram/link-code/`, {
        method: "POST",
      });
      if (!res.ok) throw await apiMutationError("Failed to create Telegram link code", res);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TELEGRAM_STATUS_QUERY_KEY });
    },
  });
}

// Unlink is reversible (relink via Connect) -- no confirmation dialog per the
// house reversible-by-default rule (UI-SPEC section 2c).
export function useUnlinkTelegram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<{ linked: boolean }> => {
      const res = await apiFetch(`${NOTIFICATIONS_PATH}telegram/unlink/`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to unlink Telegram");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TELEGRAM_STATUS_QUERY_KEY });
    },
  });
}
