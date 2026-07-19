import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAchievementsQuery } from "../../lib/api/useAchievements";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";

// useEarnToast (D-06, UI-SPEC §5) -- the subtle in-app "you earned something" feedback.
//
// This is a PURELY CLIENT-SIDE last-seen compare: it reads the newest earned_at the
// user has already been shown from localStorage, and if the achievements payload now
// carries a NEWER earned badge it opens a single lightweight success Snackbar (rendered
// by the caller), then advances the marker so the same badge never re-fires. It creates
// NO Phase-5 NotificationEvent, makes NO server call, and NEVER touches apps/notifications
// or email/Telegram -- earn feedback stays in-app only (D-06). It is SUPPRESSED entirely
// when the gamification opt-out is OFF (D-05/D-06).
//
// The marker is per-device (localStorage), so there is no server "seen" state.

const LAST_SEEN_KEY = "achievements:lastSeen";

export type EarnToast = {
  open: boolean;
  title: string;
  body: string;
  onClose: () => void;
};

export function useEarnToast(): EarnToast {
  const { t } = useTranslation("achievements");
  const { data: achievements } = useAchievementsQuery();
  const { data: settings } = useUserSettingsQuery();
  // Suppressed unless the opt-out is explicitly ON (default-safe: an unknown/loading
  // setting does NOT fire a toast).
  const gamificationEnabled = settings?.gamification_enabled === true;

  const [toast, setToast] = useState<{ open: boolean; family: string }>({
    open: false,
    family: "",
  });

  useEffect(() => {
    if (!achievements || !gamificationEnabled) return;

    const lastSeen = (() => {
      try {
        return localStorage.getItem(LAST_SEEN_KEY);
      } catch {
        return null;
      }
    })();

    // Earned badges carrying a wire date, newest since the last-seen marker.
    const earned = achievements.badges.filter((b) => b.earned && b.earned_at);
    const fresh = earned.filter((b) => !lastSeen || (b.earned_at as string) > lastSeen);
    if (fresh.length === 0) return;

    // Toast the single most-recent fresh badge (its family drives the title/name copy).
    const newest = fresh.reduce((a, b) =>
      ((a.earned_at as string) >= (b.earned_at as string) ? a : b),
    );

    // Advance the marker past every earned badge we now know about, so already-seen
    // badges never re-fire on the next render/query.
    const maxEarnedAt = earned.reduce(
      (m, b) => ((b.earned_at as string) > m ? (b.earned_at as string) : m),
      lastSeen ?? "",
    );
    try {
      localStorage.setItem(LAST_SEEN_KEY, maxEarnedAt);
    } catch {
      // Best-effort: a device that blocks localStorage still gets the one-shot toast.
    }

    setToast({ open: true, family: newest.family });
  }, [achievements, gamificationEnabled]);

  const onClose = () => setToast((s) => ({ ...s, open: false }));

  // Streak-family badges use the "streak milestone" title; everything else "new badge".
  const title = toast.family === "streak" ? t("toast.streak") : t("toast.badge");
  const body = toast.family
    ? t("toast.body", {
        name: t(`family.${toast.family}`, { defaultValue: t("family.feature") }),
      })
    : "";

  return { open: toast.open, title, body, onClose };
}
