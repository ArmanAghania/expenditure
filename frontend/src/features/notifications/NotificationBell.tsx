import { useState, type ReactNode } from "react";
import {
  IconButton,
  Badge,
  Menu,
  Box,
  Typography,
  MenuItem,
  CircularProgress,
  Alert,
  Snackbar,
} from "@mui/material";
import NotificationsIcon from "@mui/icons-material/Notifications";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import {
  useUnreadNotificationCount,
  useNotificationsList,
  useMarkNotificationRead,
  type Notification,
} from "../../lib/api/useNotifications";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { useLocale } from "../locale/LocaleProvider";
import type { CalendarPref } from "../../lib/date/dateAdapter";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { formatRelativeTime } from "./relativeTime";

// D-04 in-app notification surface. Rendered ONLY inside AppBar's authenticated
// fragment (T-05-22: notifications are never visible pre-auth). The IconButton
// mirrors the hamburger's 44x44 hit target; the anchored Menu idiom is copied
// from AppBar. Badge/dropdown semantics are UI-SPEC §1 verbatim.
export function NotificationBell() {
  const { t } = useTranslation(["notifications", "common"]);
  const { locale } = useLocale();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [errorOpen, setErrorOpen] = useState(false);
  const open = !!anchorEl;

  const { data: countData } = useUnreadNotificationCount();
  const count = countData?.count ?? 0;
  // Opening the menu enables the list query -> a fresh fetch on each open
  // (D-04). Opening marks NOTHING read; read state changes only on row click.
  const listQuery = useNotificationsList(open);
  const markRead = useMarkNotificationRead();

  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");

  // Badge content per the numeral rules: hidden at 0 (MUI showZero=false
  // default keeps the numeric 0 invisible); ">9" collapses to the localized
  // "9+"/"۹+" overflow token wrapped in an explicit LTR run so the "+" never
  // reverses under RTL; 1-9 render as Persian digits in fa.
  let badgeContent: ReactNode;
  if (count === 0) {
    badgeContent = 0;
  } else if (count > 9) {
    badgeContent = <span dir="ltr">{t("notifications:badgeOverflow")}</span>;
  } else {
    badgeContent = locale === "fa" ? toPersianDigits(count) : count;
  }

  // Accessible name always carries the EXACT count, even when the badge is
  // visually capped at "9+"; localized to Persian digits in fa.
  const rawLabel =
    count > 0
      ? t("notifications:bellLabel", { count })
      : t("notifications:bellLabelZero");
  const bellLabel = locale === "fa" ? toPersianDigits(rawLabel) : rawLabel;

  async function handleRowClick(n: Notification) {
    const unread = n.read_at === null;
    if (unread) {
      try {
        // Per-item mark-read (invalidates count + list via the hook, so the
        // badge and dot self-update). On failure, no optimistic flip sticks --
        // surface the generic error Snackbar and do not navigate.
        await markRead.mutateAsync(n.id);
      } catch {
        setErrorOpen(true);
        return;
      }
    }
    // A linked notification navigates and closes; a linkless one leaves the
    // dropdown open so the user can keep reading (UI-SPEC §1c matrix).
    if (n.link) {
      navigate(n.link);
      setAnchorEl(null);
    }
  }

  function renderContent() {
    if (listQuery.isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
          <CircularProgress size={24} aria-label={t("notifications:dropdownLoading")} />
        </Box>
      );
    }
    if (listQuery.isError) {
      return (
        <Box sx={{ p: 2 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    const items = listQuery.data ?? [];
    if (items.length === 0) {
      return (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 1,
            p: 3,
            textAlign: "center",
          }}
        >
          <NotificationsNoneIcon sx={{ color: "text.secondary" }} />
          <Typography variant="body1">{t("notifications:emptyHeading")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {t("notifications:emptyBody")}
          </Typography>
        </Box>
      );
    }
    // Render at most the 10 most recent (D-04 smallest surface: no pagination,
    // no footer, no view-all link).
    return items.slice(0, 10).map((n) => {
      const unread = n.read_at === null;
      return (
        <MenuItem
          key={n.id}
          onClick={() => handleRowClick(n)}
          sx={{ alignItems: "flex-start", px: 2, py: 1.5, whiteSpace: "normal" }}
        >
          <Box sx={{ display: "flex", gap: 0.5, width: "100%", minWidth: 0 }}>
            {unread && (
              // 8px Attention/Unread dot at the row's inline start (flex order
              // -- never absolute left, so it mirrors under RTL).
              <Box
                data-testid="notification-unread-dot"
                sx={{
                  width: 8,
                  height: 8,
                  mt: 0.75,
                  flexShrink: 0,
                  borderRadius: "50%",
                  bgcolor: "error.main",
                }}
              />
            )}
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
              <Typography variant="body1" color={unread ? "text.primary" : "text.secondary"}>
                {n.title}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {n.body}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formatRelativeTime(n.created_at, new Date(), t, calendarPref, locale)}
              </Typography>
            </Box>
          </Box>
        </MenuItem>
      );
    });
  }

  return (
    <>
      <IconButton
        aria-label={bellLabel}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        sx={{ width: 44, height: 44 }}
      >
        {/* Badge uses the DEFAULT top/right anchor (never an explicit physical
            origin) so the stylis RTL plugin flips it automatically; icon color
            inherits (neutral on the primary AppBar -- never the accent). */}
        <Badge color="error" badgeContent={badgeContent}>
          <NotificationsIcon />
        </Badge>
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
        slotProps={{ paper: { sx: { width: 360, maxWidth: "90vw" } } }}
      >
        <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {t("notifications:dropdownHeader")}
          </Typography>
        </Box>
        {renderContent()}
      </Menu>
      <Snackbar
        open={errorOpen}
        autoHideDuration={6000}
        onClose={() => setErrorOpen(false)}
      >
        <Alert severity="error" onClose={() => setErrorOpen(false)}>
          {t("common:genericError")}
        </Alert>
      </Snackbar>
    </>
  );
}
